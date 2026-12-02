// Debounced saver: keeps only the newest state; saves run one after another so
// an older PATCH can never land after a newer one.
export function createSaver(save, delayMs = 1000) {
  let pending
  let has = false
  let timer
  let chain = Promise.resolve()

  function flush() {
    clearTimeout(timer)
    if (!has) return chain
    const state = pending
    has = false
    pending = undefined
    chain = chain.catch(() => {}).then(() => save(state))
    return chain
  }

  return {
    schedule(state) {
      pending = state
      has = true
      clearTimeout(timer)
      // the save callback reports its own errors; a timer save must not throw unhandled
      timer = setTimeout(() => flush().catch(() => {}), delayMs)
    },
    flush,
    cancel() {
      clearTimeout(timer)
      has = false
      pending = undefined
    },
  }
}
