// Helper (not an API function): an answer of Claude through one tool.
/** The model answers through a tool. Sonnet 5.5 refuses a forced tool_choice, so ask for it in words (auto) and try once more if it wrote text. */
export async function askTool(client, params, name) {
  const msgs = params.messages;
  const nudge = `\n\nAnswer only by calling the ${name} tool, once, with every field filled. No text outside the tool call.`;
  const last = msgs[msgs.length - 1];
  const withNudge = [...msgs.slice(0, -1), { ...last, content: Array.isArray(last.content) ? [...last.content, { type: 'text', text: nudge.trim() }] : String(last.content) + nudge }];
  let r = await client.messages.create({ ...params, tool_choice: { type: 'auto' }, messages: withNudge });
  if (!r.content.some((x) => x.type === 'tool_use' && x.name === name)) {
    r = await client.messages.create({ ...params, tool_choice: { type: 'auto' }, messages: [...withNudge, { role: 'assistant', content: r.content.filter((x) => x.type === 'text' && x.text.trim()).length ? r.content.filter((x) => x.type === 'text') : [{ type: 'text', text: '…' }] }, { role: 'user', content: `Call the ${name} tool now.` }] });
  }
  return r;
}
