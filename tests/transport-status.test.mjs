import test from 'node:test'
import assert from 'node:assert/strict'
import {transportStatusLabel} from '../lib/events.js'
const event={event_key:'event:908'}
test('no responses never means transport is arranged',()=>assert.equal(transportStatusLabel(event,[]),'Nog geen vervoersreacties'))
test('responses for another fixture do not falsely indicate transport is arranged',()=>assert.equal(transportStatusLabel(event,[{event_key:'event:123',mode:'driver',seats_available:3}]),'Nog geen vervoersreacties'))
test('one passenger shortage is visible without exclamation mark',()=>assert.equal(transportStatusLabel(event,[{event_key:event.event_key,mode:'passenger',seats_available:0}]),'1 plek nodig'))
test('self transport is not falsely marked as no response',()=>assert.equal(transportStatusLabel(event,[{event_key:event.event_key,mode:'self',seats_available:0}]),'Geen meerijders'))
