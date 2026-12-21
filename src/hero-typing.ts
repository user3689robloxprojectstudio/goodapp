export const heroPhrases = ['made by creators.', 'built to inspire.', 'ready to explore.']
export const heroTypingPlaceholder = heroPhrases.reduce((longest, phrase) => phrase.length > longest.length ? phrase : longest, '')

export type HeroTypingState = { index: number; length: number; direction: 1 | -1; delay: number }

export const initialHeroTyping: HeroTypingState = { index: 0, length: heroPhrases[0].length, direction: -1, delay: 2000 }

export function advanceHeroTyping(state: HeroTypingState): HeroTypingState {
  if (state.direction === -1 && state.length === 0) {
    return { index: (state.index + 1) % heroPhrases.length, length: 0, direction: 1, delay: 300 }
  }
  const length = state.length + state.direction
  if (state.direction === 1 && length === heroPhrases[state.index].length) {
    return { index: state.index, length, direction: -1, delay: 2000 }
  }
  return { index: state.index, length, direction: state.direction, delay: state.direction === 1 ? 100 : 60 }
}
