// /cc-stln-repos: a pane with the repos of this session, where Enter shows or hides the row of one in
// the status line. scripts/statusline.sh writes the list (<session_id>.rows) and reads the picks
// (<session_id>.choice); both files are described there. A mod cannot make Claude Code run the status line
// again, so a pick shows at its next run: a message, the slash menu, or refreshInterval (a minute).
import type { EngineInterface, Register } from 'claude-code'

const NAME = 'cc-stln-repos'

type Row = { root: string; label: string; isMerged: boolean; isShown: boolean }

const readLines = async ($: EngineInterface, path: string) =>
  (await $.fs.exists(path)) ? (await $.fs.read(path)).split('\n').filter(line => line !== '') : []

const statePath = async ($: EngineInterface) => {
  const config = (await $.env.get('CLAUDE_CONFIG_DIR')) || `${await $.env.get('HOME')}/.claude`

  return `${config}/cc-stln/state/${await $.session.id()}`
}

const readRows = async ($: EngineInterface): Promise<Row[]> => {
  const state = await statePath($)
  const picks = new Set(await readLines($, `${state}.choice`))

  return (await readLines($, `${state}.rows`)).map(line => {
    const [auto = '', branch = '', name = '', ...rest] = line.split('\t')
    const root = rest.join('\t')
    const isMerged = auto === 'merged'

    return {
      root,
      label: `${name} (${branch})`.replace(/\p{Cc}/gu, ' '),
      isMerged,
      isShown: picks.has(`show ${root}`) || (!isMerged && !picks.has(`hide ${root}`)),
    }
  })
}

const toggle = async ($: EngineInterface, root: string) => {
  const row = (await readRows($)).find(one => one.root === root)
  if (row === undefined) return
  const path = `${await statePath($)}.choice`
  const picks = (await readLines($, path)).filter(line => line !== `show ${root}` && line !== `hide ${root}`)
  // a pick that equals the default is no pick: the repo follows its merge state again
  if (row.isShown !== row.isMerged) picks.push(`${row.isShown ? 'hide' : 'show'} ${root}`)
  // moved into place, as the status line may read the file at any time
  await $.fs.write(`${path}.new`, picks.map(line => `${line}\n`).join(''))
  await $.fs.rename(`${path}.new`, path)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: NAME,
      description: 'Pick which repos the status line shows',
      immediate: true,
    })

    return next(e)
  })

  on('command.run', { command: NAME }, async $ => {
    const rows = await readRows($)
    if (rows.length === 0) return { text: 'No other repos in the status line of this session.' }
    await $.ui.open({ id: NAME, title: 'Status line repos', focus: true, closeOnEscape: true, rows: rows.length + 3 })

    return { text: 'Pick the repos to show in the status line.' }
  })

  on('ui.render', { component: 'Pane', requestId: NAME }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const rows = await readRows($)

    return (
      <Box flexDirection="column">
        {rows.map((row, i) => (
          <Button
            key={row.root}
            plain
            {...(i === 0 ? { autoFocus: true as const } : {})}
            onPress={async () => {
              await toggle($, row.root)
              $.ui.invalidate('ui.render')
            }}
          >
            {`${row.isShown ? '[x]' : '[ ]'} ${row.label}${row.isMerged ? ' · merged' : ''}`}
          </Button>
        ))}
        <Text dimColor>Up/Down: move · Enter: show or hide · Esc: close</Text>
        <Text dimColor>The status line follows at its next refresh, by default within a minute.</Text>
      </Box>
    )
  })
}
