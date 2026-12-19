import assert from 'node:assert/strict'
import {analyze,matches,csv} from './logic.ts'
const pages=[{text:'INVOICE\nVendor: Paper Co'},{text:'Total ₹420\nhello@example.org'}]
const d={pages,...analyze(pages)}
assert.equal(d.category,'Invoice')
assert.equal(d.fields[1].page,2)
assert.equal(d.fields[2].value,'hello@example.org')
assert(matches(d,'420 paper'))
assert(!matches(d,'coffee'))
assert(csv([{value:'=2+2'}]).includes("'=2+2"))
assert.equal(analyze([]).category,'General')
console.log('7 checks passed')
