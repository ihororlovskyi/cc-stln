import { expect, mock, test } from 'claude-code/testing'

const STATE = '/cfg/cc-stln/state/s1'
const PANE = {
  plugin: 'cc-stln-repos',
  component: 'Pane',
  requestId: 'cc-stln-repos',
  surface: 'terminal',
  props: {
    title: 'Status line repos',
    isFocused: true,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

test('a press shows or hides a repo, and a second one goes back to the default', async ($, on) => {
  const files: Record<string, string> = {
    [`${STATE}.rows`]: 'shown\tdev\tacme/app\t/w/my app\nmerged\tmain\tacme/lib\t/w/lib\n',
    [`${STATE}.choice`]: 'hide /w/gone\n',
  }
  mock.env(on, { CLAUDE_CONFIG_DIR: '/cfg', HOME: '/home' })
  on('session.id', () => ({ value: 's1' }))
  on('fs.exists', (_, e) => ({ value: e.path in files }))
  on('fs.read', (_, e) => ({ value: files[e.path] ?? '' }))
  on('fs.write', (_, e) => {
    files[e.path] = e.text

    return { value: undefined }
  })
  on('fs.rename', (_, e) => {
    files[e.to] = files[e.from] ?? ''
    delete files[e.from]

    return { value: undefined }
  })

  const ui = await $.ui.mount(PANE)
  const text = async (key: string) => (await ui.find({ key }))?.text
  expect(await text('/w/my app')).toBe('[x] acme/app (dev)')
  expect(await text('/w/lib')).toBe('[ ] acme/lib (main) · merged')

  await ui.press({ key: '/w/my app' })
  await ui.press({ key: '/w/lib' })
  expect(files[`${STATE}.choice`]).toBe('hide /w/gone\nhide /w/my app\nshow /w/lib\n')
  expect(await text('/w/my app')).toBe('[ ] acme/app (dev)')
  expect(await text('/w/lib')).toBe('[x] acme/lib (main) · merged')

  await ui.press({ key: '/w/my app' })
  await ui.press({ key: '/w/lib' })
  expect(files[`${STATE}.choice`]).toBe('hide /w/gone\n')
  await ui.unmount()
})
