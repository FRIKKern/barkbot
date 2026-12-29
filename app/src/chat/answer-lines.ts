import type {Bubble} from './useConversation'

// Use the card's rows. A comma in a label can look just like the gap between two choices.
export function answerLines(answer: NonNullable<Bubble['answered']>): string {
  return (answer.picks ?? [answer])
    .map(({letter, label}) => (letter && letter !== '·' ? `${letter}. ${label}` : label))
    .join('\n')
}
