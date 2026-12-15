"""Parse README links, HTML pictures and SVGs using only the standard library."""

import json
import posixpath
import re
import sys
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree


BRAND = Path("docs/images/brand")
LIMIT = 300_000
NS = "{http://www.w3.org/2000/svg}"
HEROES = {BRAND / "hero-light.svg", BRAND / "hero-dark.svg", Path("docs/images/hero.svg")}
ROT = re.compile(r"\b(?:TBD|TODO|FIXME|Claude|(?:Chat)?GPT|Gemini|Astra|Opus|Fable|Neon)\b|/Users/", re.I)


def srcset_urls(value):
    # Read the URL first: commas inside the URL (e.g. data:) are not separators.
    while value := value.lstrip(" ,\t\r\n\f"):
        url, *rest = re.split(r"[ \t\r\n\f]+", value, maxsplit=1)
        yield url.rstrip(",")
        value = rest[0] if rest else ""
        if not url.endswith(","):
            value = value.partition(",")[2]


def has_heading(target, fragment):
    for title in re.findall(r"^#{1,6}\s+(.+)$", target.read_text(encoding="utf-8"), re.M):
        slug = re.sub(r"[^\w -]", "", title.lower()).replace(" ", "-")
        if slug == fragment:
            return True
    return False


class Images(HTMLParser):
    def __init__(self, root):
        super().__init__()
        self.root = root.resolve()
        self.groups = [set()]
        self.picture = None
        self.failures = set()
        self.svgs = set()
        self.milestones = {}
        self.links = 0

    def link(self, ref, image=False):
        try:
            url = urlsplit(ref)
            if url.scheme or url.netloc:
                return
            self.links += 1
            file = Path(posixpath.normpath(unquote(url.path or "README.md")))
            if file.suffix.lower() == ".svg":
                # check_svg checks existence and containment, including brand symlinks.
                self.svgs.add(file)
                return file
            target = (self.root / file).resolve()
            if not target.is_relative_to(self.root) or not target.exists() or (image and not target.is_file()):
                self.failures.add(f"broken link {ref}")
            elif url.fragment and file.suffix == ".md" and not has_heading(target, unquote(url.fragment)):
                self.failures.add(f"missing heading {ref}")
            return file
        except (OSError, RuntimeError, ValueError):
            self.failures.add(f"invalid link {ref}")

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and attrs.get("href"):
            self.link(attrs["href"])
        if tag == "picture":
            self.picture = set()
            self.groups.append(self.picture)
            self.dark = self.light = False
        if tag not in ("source", "img"):
            return
        refs = list(srcset_urls(attrs.get("srcset") or ""))
        if attrs.get("src"):
            refs.append(attrs["src"])
        for ref in refs:
            file = self.link(ref, image=True)
            if file and BRAND in file.parents:
                group = self.picture if self.picture is not None else self.groups[0]
                group.add(file)
        if self.picture is None:
            return
        if tag == "source" and re.fullmatch(r"\(\s*prefers-color-scheme\s*:\s*dark\s*\)", attrs.get("media") or "", re.I):
            self.dark = bool(refs and attrs.get("srcset")) and all("-dark." in ref for ref in refs)
        if tag == "img":
            self.light = "-light." in (attrs.get("src") or "")
            if not (attrs.get("alt") or "").strip():
                self.failures.add("picture needs non-empty alt text")
            if "milestones-light.svg" in (attrs.get("src") or ""):
                self.milestones["alt"] = attrs.get("alt")

    def handle_endtag(self, tag):
        if tag == "picture" and self.picture is not None:
            if not self.dark or not self.light:
                self.failures.add("picture needs a dark source and light fallback")
            self.picture = None


def svg_safety(svg, file):
    styles = []
    for node in svg.iter():
        tag = node.tag.split("}")[-1].lower()
        if tag in ("script", "foreignobject"):
            return f"forbidden <{tag}>"
        if tag == "style":
            styles.append(node.text or "")
        elif ROT.search(node.text or ""):
            return "placeholder, model name or local path in SVG text"
        for attr, value in node.attrib.items():
            name = attr.split("}")[-1].lower()
            if name.startswith("on"):
                return "event handler in SVG"
            if name in ("href", "src") and not value.startswith("#"):
                return "external SVG reference"
            if "url(" in value.lower() or name == "style":
                styles.append(value)
    css = "\n".join(styles)
    if re.search(r"@import\b", css, re.I):
        return "external CSS import"
    for url in re.findall(r"url\s*\(([^)]*)\)", css, re.I):
        if not re.fullmatch(r"#[\w.-]+|data:font/woff2;base64,[A-Za-z0-9+/=]+", url.strip(" \t\n'\"")):
            return "external SVG URL"
    for steps in re.findall(r"\bsteps\(\s*([^,)]+)", css, re.I):
        if not re.fullmatch("[1-9][0-9]*", steps.strip()):
            return "steps() must use whole stitches"
    if file in HEROES:
        if not re.fullmatch(r"0 0 830 [1-9]\d*", svg.get("viewBox", "")):
            return "hero viewBox must be 830 units wide"
        for tag in ("title", "desc"):
            if not svg.findtext(NS + tag, "").strip():
                return f"hero needs a non-empty <{tag}>"
        if file.name == "hero.svg" and not re.search(r"@media\s*\(prefers-color-scheme:\s*dark\)", css):
            return "auto hero needs dark mode"
        if not re.search(r"@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^@]*animation:\s*none", css):
            return "hero needs a prefers-reduced-motion rest frame"


def check_svg(root, file, milestones):
    try:
        asset = root / file
        boundary = root / BRAND if BRAND in file.parents else root
        if not asset.resolve().is_relative_to(boundary) or not asset.is_file():
            return "missing brand SVG" if BRAND in file.parents else "missing SVG"
        with asset.open("rb") as source:
            contents = source.read(LIMIT + 1)
    except (OSError, RuntimeError, ValueError):
        return "cannot read brand SVG"
    if len(contents) > LIMIT:
        return f"brand SVG exceeds {LIMIT:,} bytes"
    owner_path = "/Users/"
    if any(owner_path.encode(encoding) in contents for encoding in ("utf-8", "utf-16-le", "utf-16-be")):
        return "brand SVG contains a /Users/ path"
    if re.search(br"<!DOCTYPE|<\?xml-stylesheet", contents, re.I):
        return "unexpected XML declaration"
    try:
        svg = ElementTree.fromstring(contents)
    except (ElementTree.ParseError, LookupError, ValueError):
        return "brand SVG is not well-formed XML"
    if svg.tag != NS + "svg":
        return "brand SVG must have an <svg> root in the SVG namespace"
    if re.search(br'https?://', contents.replace(b'http://www.w3.org/2000/svg', b''), re.I):
        return "external URL in SVG"
    for node in svg.iter():
        if any(owner_path in value for value in (node.text or "", node.tail or "", *node.attrib.values())):
            return "brand SVG contains a /Users/ path"
    if file.name.startswith("milestones-"):
        milestones[file.name] = {
            "description": svg.findtext(NS + "desc", ""),
            "labels": ["".join(t.itertext()).strip() for t in svg.iter(NS + "text")],
        }
    return svg_safety(svg, file)


def check(readme):
    images = Images(readme.parent)
    failures = images.failures
    markdown = readme.read_text(encoding="utf-8")
    for number, line in enumerate(markdown.splitlines(), 1):
        if ROT.search(unescape(line)):
            failures.add(f"line {number}: placeholder, model name or local path")
    prose = re.sub(r"<!--.*?-->|^```.*?^```|`[^`\n]*`", "", markdown, flags=re.S | re.M)
    images.feed(prose)
    images.close()
    if images.picture is not None:
        failures.add("unclosed picture")
    # Inline links (including linked images) and reference definitions. Titles follow the destination.
    for match in re.finditer(r"(?:\]\(\s*|^ {0,3}\[[^\]\n]+\]:\s*)(?:<([^>\n]+)>|((?:[^\s()]|\([^()\n]*\))+))", prose, re.M):
        images.link(unescape(match[1] or match[2]))
    files = set().union(*images.groups)
    for group in images.groups:
        for file in group:
            pair = re.fullmatch(r"(.+)-(dark|light)\.svg", file.name)
            if not pair:
                failures.add(f"{file}: expected a -dark.svg or -light.svg filename")
                continue
            stem, theme = pair.groups()
            other = "light" if theme == "dark" else "dark"
            counterpart = file.with_name(f"{stem}-{other}.svg")
            if counterpart not in group:
                failures.add(f"{file}: missing dark/light counterpart reference {counterpart}")
    for file in images.svgs:
        problem = check_svg(images.root, file, images.milestones)
        if problem:
            failures.add(f"{file}: {problem}")
    return {"count": len(files), "links": images.links, "failures": sorted(failures), "milestones": images.milestones,
            "heroes": sorted(str(f) for f in images.svgs & HEROES)}


if __name__ == "__main__":
    print(json.dumps(check(Path(sys.argv[1]))))
