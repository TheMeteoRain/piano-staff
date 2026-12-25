import {
  drillItems,
  isRight,
  pickWeighted,
  question,
  type DrillId,
  type Question,
  type Random,
} from './drills'

export const ROUND_LENGTH = 20

export interface Answer {
  item: string
  /** the answer given; null when the time ran out */
  given: string | null
  correct: boolean
  /** time to answer */
  ms: number
}

export interface RoundOptions {
  random: Random
  /** how often each item comes up (missWeights); 1 when missing */
  weights?: Record<string, number>
  /** questions in the round */
  length?: number
}

/** A round of a drill: a fixed number of questions, all drawn at the start,
 * and the answers. Items come up as often as their weight, never the same
 * one twice in a row. */
export function startRound(id: DrillId, options: RoundOptions) {
  const { random, weights = {} } = options
  const length = options.length ?? ROUND_LENGTH
  const items = drillItems(id)
  const questions: Question[] = []
  const answers: Answer[] = []

  while (questions.length < length) {
    const last = questions[questions.length - 1]?.item
    const pool = items.filter((item) => item !== last)
    questions.push(question(id, pickWeighted(pool, weights, random), random))
  }

  const mistakes = () => answers.filter((a) => !a.correct).length
  const over = () => answers.length >= length

  return {
    drill: id,
    length,
    answers: answers as readonly Answer[],
    /** the question being asked; undefined once the round is over */
    current(): Question | undefined {
      return over() ? undefined : questions[answers.length]
    },
    /** the question last answered, as it was asked */
    lastAsked(): Question | undefined {
      return questions[answers.length - 1]
    },
    /** the current question and up to `count - 1` after it */
    ahead(count: number): Question[] {
      if (over()) return []
      return questions.slice(answers.length, answers.length + count)
    },
    /** Answers the current question (null: the time ran out; `exact`: see
     * isRight). Returns whether the answer was right. */
    answer(given: string | null, ms: number, exact = false): boolean {
      const q = this.current()
      if (!q) throw new Error('The round is over')
      const correct = given !== null && isRight(id, q.item, given, exact)
      answers.push({ item: q.item, given, correct, ms })
      return correct
    },
    correct: () => answers.length - mistakes(),
    mistakes,
    over,
  }
}

export type Round = ReturnType<typeof startRound>
