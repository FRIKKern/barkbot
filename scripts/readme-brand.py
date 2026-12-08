"""Check the SVGs used by README's HTML image tags."""

import json
import posixpath
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree


BRAND = Path("docs/images/brand")
LIMIT = 300_000
SVG = "{http://www.w3.org/2000/svg}svg"


def srcset_urls(value):
    # Read the URL first: commas inside the URL (e.g. data:) are not separators.
    while value := value.lstrip(" ,\t\r\n\f"):
        url, *rest = re.split(r"[ \t\r\n\f]+", value, maxsplit=1)
        yield url.rstrip(",")
        value = rest[0] if rest else ""
        if not url.endswith(","):
            value = value.partition(",")[2]


class Images(HTMLParser):
    def __init__(self):
        super().__init__()
        self.groups = [set()]
        self.picture = None

    def handle_starttag(self, tag, attrs):
        if tag == "picture":
            self.picture = set()
            self.groups.append(self.picture)
        if tag not in ("source", "img"):
            return
        attrs = dict(attrs)
        refs = list(srcset_urls(attrs.get("srcset") or ""))
        if tag == "img" and attrs.get("src"):
            refs.append(attrs["src"])
        for ref in refs:
            try:
                url = urlsplit(ref)
            except ValueError:
                continue
            file = Path(posixpath.normpath(unquote(url.path)))
            if not (url.scheme or url.netloc) and BRAND in file.parents:
                group = self.picture if self.picture is not None else self.groups[0]
                group.add(file)

    def handle_endtag(self, tag):
        if tag == "picture":
            self.picture = None


def check_svg(root, file):
    try:
        asset = root / file
        if not asset.resolve().is_relative_to(root.resolve() / BRAND) or not asset.is_file():
            return "missing brand SVG"
        with asset.open("rb") as source:
            contents = source.read(LIMIT + 1)
    except (OSError, RuntimeError, ValueError):
        return "cannot read brand SVG"
    if len(contents) > LIMIT:
        return f"brand SVG exceeds {LIMIT:,} bytes"
    owner_path = "/Users/"
    if any(owner_path.encode(encoding) in contents for encoding in ("utf-8", "utf-16-le", "utf-16-be")):
        return "brand SVG contains a /Users/ path"
    try:
        svg = ElementTree.fromstring(contents)
    except (ElementTree.ParseError, LookupError, ValueError):
        return "brand SVG is not well-formed XML"
    if svg.tag != SVG:
        return "brand SVG must have an <svg> root in the SVG namespace"
    for node in svg.iter():
        if any(owner_path in value for value in (node.text or "", node.tail or "", *node.attrib.values())):
            return "brand SVG contains a /Users/ path"
    return None


def check(readme):
    images = Images()
    images.feed(readme.read_text(encoding="utf-8"))
    images.close()
    files = set().union(*images.groups)
    failures = set()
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
    for file in files:
        problem = check_svg(readme.parent, file)
        if problem:
            failures.add(f"{file}: {problem}")
    return {"count": len(files), "failures": sorted(failures)}


if __name__ == "__main__":
    print(json.dumps(check(Path(sys.argv[1]))))
