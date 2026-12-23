/** Pure checks for the panel's conversation summary (no browser needed). */
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = fs.readFileSync(fileURLToPath(new URL('../client.js', import.meta.url)), 'utf8')
const start = source.indexOf('    const CJK_CHAR')
const end = source.indexOf('     * Hooks')
if (start < 0 || end < 0) throw new Error('cannot locate pure-function block')
const slice = source.slice(start, source.lastIndexOf('/*', end))
const {
  recordedSteps, minuteReadings, conversationTotal, recentSteps, stepReading, usageTotals,
  formatPercent, formatTokens, formatDuration,
} = new Function(slice + '\nreturn { recordedSteps, minuteReadings, conversationTotal, recentSteps, stepReading, usageTotals, formatPercent, formatTokens, formatDuration }')()

const at = time => ({ kind: 'assistant', turn: 1, step: 1, timing: { stepStartTime: time, completedTime: time + 1000 }, blocks: [] })
const nodes = [
  at(0),
  { ...at(5000), turn: 1, step: 2 },
  { ...at(20000), turn: 2, step: 1 },
  { kind: 'user', turn: 2 },
  { kind: 'assistant', turn: 2, step: 2, timing: null, blocks: [] },
]

if (recordedSteps(nodes).length !== 4) throw new Error('all assistant steps should be recorded')
if (recordedSteps(nodes)[0].turn !== 2) throw new Error('recorded steps should be newest first')
// turn 1: 0→6000 (6000), turn 2: 20000→21000 (1000); the user-idle gap is excluded.
if (conversationTotal(nodes) !== 7000) throw new Error('conversation total should sum per-turn active spans')
if (conversationTotal([]) !== 0) throw new Error('empty conversation should be zero')
if (conversationTotal(nodes, 2000) !== 9000) throw new Error('conversation total should include the in-flight turn span')

// inputTokens is the uncached input on providers that omit uncachedInputTokens.
const inputOnly = { kind: 'assistant', turn: 1, step: 1, blocks: [], timing: { stepStartTime: 0, completedTime: 2000 }, usage: { inputTokens: 522, cacheReadTokens: 19072, outputTokens: 147 } }
const reading = stepReading(inputOnly)
if (reading.billed !== 19594 || reading.cacheHit !== '97') throw new Error('step reading should count inputTokens as uncached input')
const totals = usageTotals(inputOnly.usage)
if (totals.uncached !== 522 || totals.billed !== 19594 || totals.cacheHit !== '97') throw new Error('usage totals should count inputTokens as uncached input')

// A short final step must stay the "last step" instead of showing an older, faster one.
const measurable = { ...inputOnly, step: 1, usage: { inputTokens: 100, outputTokens: 200 }, timing: { stepStartTime: 0, firstTokenTime: 200, completedTime: 3200 } }
const short = { ...inputOnly, step: 2, usage: { inputTokens: 100, outputTokens: 8 }, timing: { stepStartTime: 4000, firstTokenTime: 4200, completedTime: 5200 } }
const latest = recentSteps([measurable, short], 1)[0]
if (latest.step !== 2 || latest.rate !== null) throw new Error('recentSteps should keep the newest step even when its rate is unmeasurable')

if (formatPercent(999, 1000) !== '99.9' || formatPercent(995, 1000) !== '99.5' || formatPercent(1000, 1000) !== '100') throw new Error('partial cache hit must never render as 100%')
if (formatTokens(999.6) !== '1K' || formatTokens(999.4) !== '999' || formatTokens(999_999) !== '1M') throw new Error('token units should carry rounding into the next unit')
if (formatDuration(999.6) !== '1.0s' || formatDuration(9_999) !== '10s' || formatDuration(59_999) !== '1m00s') throw new Error('duration should not round into an inconsistent boundary')

// Steps that settle in the same clock minute share one bucket. The bucket rate
// is total output over total decode time, not a plain average of step rates.
const timed = (step, start, output) => ({
  kind: 'assistant', turn: 1, step,
  timing: { stepStartTime: start, firstTokenTime: start + 500, completedTime: start + 2500 },
  usage: { outputTokens: output, inputTokens: 100, cacheReadTokens: 1900 },
})
const minutes = minuteReadings(recordedSteps([
  timed(3, 120_000, 400),
  timed(1, 0, 500),
  timed(2, 3_000, 500),
  { ...timed(4, 240_000, 5), timing: { stepStartTime: 240_000, firstTokenTime: 240_100, completedTime: 240_500 } },
]))
if (minutes.length !== 2) throw new Error('minuteReadings should group steps by clock minute and drop unmeasurable minutes')
const [firstMinute, lastMinute] = minutes
if (firstMinute.count !== 2 || firstMinute.output !== 1000 || firstMinute.rate !== 250 || firstMinute.ttft !== 500 || firstMinute.total !== 5000) {
  throw new Error('minute bucket should aggregate count, output, decode rate, TTFT and elapsed time')
}
if (firstMinute.billed !== 4000 || firstMinute.cacheHit !== '95') throw new Error('minute bucket should merge usage for its cache hit')
if (lastMinute.output !== 400 || lastMinute.rate !== 200 || !/^\d\d:\d\d$/.test(firstMinute.time)) {
  throw new Error('minute buckets should stay oldest-first with clock labels')
}

console.log('dashboard ok · minutes, steps, elapsed, input usage, formatting')
