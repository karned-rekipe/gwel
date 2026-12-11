export type AsyncQueue = <Result>(operation: () => Promise<Result>) => Promise<Result>

export const createAsyncQueue = (): AsyncQueue => {
  let tail: Promise<void> = Promise.resolve()

  return <Result>(operation: () => Promise<Result>): Promise<Result> => {
    const result = tail.then(operation)
    tail = result.then(() => undefined, () => undefined)
    return result
  }
}
