/** Pure checks for the panel's conversation summary (no browser needed). */
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = fs.readFileSync(fileURLToPath(new URL('../client.js', import.meta.url)), 'utf8')
const start = source.indexOf('    const CJK_CHAR')
const end = source.indexOf('     * Hooks')
if (start < 0 || end < 0) throw new Error('cannot locate pure-function block')
const slice = source.slice(start, source.lastIndexOf('/*', end))
const { recordedSteps, conversationTotal } = new Function(slice + '\nreturn { recordedSteps, conversationTotal }')()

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
console.log('dashboard ok · recorded steps + per-turn elapsed')
