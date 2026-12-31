#!/usr/bin/env node
// Stub `codex app-server`: no model, no account. The chat turn asks an async question; every other turn echoes the exact prompt it was given.
import readline from 'node:readline';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
if (process.argv.includes('--version')) { console.log('codex-cli 0.180.0'); process.exit(0); }
const fixture = JSON.parse(fs.readFileSync(''+import.meta.dirname+'/provider/testFixtures/codexMultiAgentWire.json', 'utf8')).responses;
const send = (m) => process.stdout.write(JSON.stringify(m) + '\n');
const log = (o) => fs.appendFileSync('/tmp/e2e-codex-wire.log', JSON.stringify(o) + '\n');
const model = {id: 'gpt-6.3-astra', model: 'gpt-6.3-astra', displayName: 'GPT-6.3 Astra', description: 'stub', hidden: false, isDefault: true, defaultReasoningEffort: 'medium', supportedReasoningEfforts: [{reasoningEffort: 'medium', description: 'Medium'}]};
const thread = (id, cwd) => ({...fixture.threadStart, model: model.id, cwd, runtimeWorkspaceRoots: [cwd], instructionSources: [], thread: {...fixture.threadStart.thread, id, sessionId: id, cwd}});
const results = {
  initialize: () => ({userAgent: 'mock-codex/0.180.0', codexHome: process.env.CODEX_HOME ?? '/tmp', platformFamily: 'unix', platformOs: 'linux'}),
  'account/read': () => ({account: {type: 'chatgpt', email: 'desk@example.test', planType: 'plus'}, requiresOpenaiAuth: true}),
  'skills/list': (p) => ({data: (p?.cwds ?? []).map((cwd) => ({cwd, errors: [], skills: []}))}),
  'config/read': () => ({config: {}, origins: {}}),
  'configRequirements/read': () => ({requirements: null}),
  'model/list': () => ({data: [model], nextCursor: null}),
  'mcpServerStatus/list': () => ({data: [], nextCursor: null}),
  'thread/start': (p) => thread(randomUUID(), p?.cwd ?? '/home/user/t3'),
  'thread/resume': (p) => thread(p.threadId, p?.cwd ?? '/home/user/t3'),
  'thread/goal/get': () => ({goal: null}),
  'thread/inject_items': () => ({}),
  'thread/name/set': () => ({}),
  'thread/unsubscribe': () => ({status: 'unsubscribed'}),
};
readline.createInterface({input: process.stdin}).on('line', (line) => {
  const m = JSON.parse(line);
  if (!m.method) return;
  if (m.id === undefined) return;
  if (m.method === 'turn/start') {
    const threadId = m.params.threadId, turn = {...fixture.turnStart.turn, id: randomUUID()};
    const text = (m.params.input ?? []).map((i) => i.text ?? '').join(' ');
    log({codexThread: threadId, prompt: text});
    send({id: m.id, result: {turn}});
    send({method: 'turn/started', params: {threadId, turn}});
    const emit = (item) => { for (const [method, at] of [['item/started', 'startedAtMs'], ['item/completed', 'completedAtMs']]) send({method, params: {threadId, turnId: turn.id, item, [at]: Date.now()}}); };
    const say = (text) => emit({type: 'agentMessage', id: randomUUID(), text, phase: null, memoryCitation: null});
    setTimeout(() => {
      if (/plan the release$/.test(text)) {
        emit({type: 'agentMessage', id: randomUUID(), text: 'Delete the old release notes?', phase: null, memoryCitation: null, delivery: 'async', questions: [{title: 'Delete the old release notes?', options: ['Yes', 'No']}]});
        say('The plan is ready. I need one answer to go on.');
      } else if (/daily check$/.test(text)) say('Daily check: 3 stale branches found. Remove them all?');
      else say('Prompt this session received:\n\n```text\n' + text + '\n```');
      send({method: 'turn/completed', params: {threadId, turn: {...turn, status: 'completed'}}});
    }, 300);
    return;
  }
  const make = results[m.method];
  if (!make) log({unhandled: m.method});
  send(make ? {id: m.id, result: make(m.params)} : {id: m.id, error: {code: -32601, message: 'Method not found: ' + m.method}});
});
