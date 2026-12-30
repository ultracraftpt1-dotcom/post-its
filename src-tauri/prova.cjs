// Instala a app no Windows do GitHub e confirma que abre, guarda e volta a abrir.
const { execFileSync, spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '..')
const { chromium } = require(path.join(root, 'prova/node_modules/playwright-core'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const check = (name, ok, extra = '') => {
  console.log(ok ? 'ok  ' : 'FALHA', name, extra)
  if (!ok) process.exitCode = 1
}
const ps = (script) =>
  execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim()
const count = () => Number(ps("@(Get-Process post-its -ErrorAction SilentlyContinue).Count"))
const screen = (name) =>
  ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing
    $b=[Windows.Forms.SystemInformation]::VirtualScreen
    $i=New-Object Drawing.Bitmap $b.Width,$b.Height
    [Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size)
    $i.Save('${path.join(root, 'prova', name)}')`)

const nsis = path.join(__dirname, 'target/release/bundle/nsis')
const exe = path.join(process.env.LOCALAPPDATA, 'Post-its', 'post-its.exe')
// O WebView2 ignora a variável de ambiente numa conta de administrador, como a do GitHub.
const debug = () =>
  ps(`$k='HKLM:\\Software\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments'
    New-Item $k -Force | Out-Null
    Set-ItemProperty $k 'post-its.exe' '--remote-debugging-port=9222'`)
const launch = () => spawn(exe, { detached: true, stdio: 'ignore' }).unref()
async function open() {
  launch()
  for (let i = 0; i < 40; i++) {
    await sleep(500)
    try {
      const browser = await chromium.connectOverCDP('http://127.0.0.1:9222')
      const page = browser.contexts()[0].pages()[0]
      await page.waitForSelector('.home, .board', { timeout: 15000 })
      return { browser, page }
    } catch (e) {
      if (i === 39) throw e
    }
  }
}
async function goBack(page, name) {
  const state = () =>
    page.evaluate(() => [location.hash, document.documentElement.dataset.nav, document.visibilityState, !!document.querySelector('.home')].join())
  await page.click('.back')
  const ok = await page.waitForSelector('.home', { timeout: 4000 }).then(() => true, () => false)
  check(`volta às pastas (${name})`, ok, await state())
  await page.waitForTimeout(900)
  if (!ok) await page.evaluate(() => (location.hash = ''))
  await page.waitForTimeout(600)
}

// Fechar pela janela, como quem carrega no X.
async function close(browser) {
  await browser.close()
  ps('(Get-Process post-its).CloseMainWindow()')
  for (let i = 0; i < 20 && count(); i++) await sleep(250)
  check('fecha', count() === 0)
  await sleep(1500)
}

async function main() {
  const setup = fs.readdirSync(nsis).find((f) => f.endsWith('.exe'))
  execFileSync(path.join(nsis, setup), ['/S'])
  check('instala', fs.existsSync(exe))
  const links = ps(`Get-ChildItem "$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs","$([Environment]::GetFolderPath('Desktop'))" -Recurse -Filter 'Post-its.lnk' | % FullName`)
  check('atalhos', links.split('\n').length === 2, links)
  ps(`Add-Type -AssemblyName System.Drawing
    [Drawing.Icon]::ExtractAssociatedIcon('${exe}').ToBitmap().Save('${path.join(root, 'prova', 'icone.png')}')`)

  debug()
  // Primeira vez de todas sem internet: vale a cópia que vem no instalador.
  const hosts = 'C:\\Windows\\System32\\drivers\\etc\\hosts'
  const before = fs.readFileSync(hosts, 'utf8')
  const latest = fs.readFileSync(path.join(root, 'docs/index.html'), 'utf8').replaceAll('\r\n', '\n')
  fs.writeFileSync(hosts, `${before}\r\n127.0.0.1 ultracraftpt1-dotcom.github.io\r\n`)
  ps('ipconfig /flushdns')
  let first = await open()
  check('abre sem internet logo na primeira vez', first.page.url().endsWith('index.html'), first.page.url())
  const own = await first.page.evaluate(() => fetch('index.html').then((r) => r.text()))
  check('traz a versão atual no instalador', own.replaceAll('\r\n', '\n') === latest)
  await first.page.click('[aria-label="Nova pasta"]')
  await first.page.fill('dialog input', 'Sem rede')
  await first.page.click('text=Criar pasta')
  await first.page.waitForSelector('.board')
  await first.page.waitForTimeout(1500)
  screen('sem-rede.png')
  await close(first.browser)
  first = await open()
  check('continua sem internet na segunda vez', await first.page.locator('text=Sem rede').count() > 0, first.page.url())
  await close(first.browser)
  fs.writeFileSync(hosts, before)
  ps('ipconfig /flushdns')

  launch()
  await sleep(15000)
  screen('normal.png')
  check('abre uma janela', ps('(Get-Process post-its).MainWindowTitle') === 'Post-its')
  ps('(Get-Process post-its).CloseMainWindow()')
  await sleep(2500)

  let { browser, page } = await open()
  // O que se vê tem de ser a versão que está publicada agora, e não uma antiga.
  check('com internet mantém o que se fez sem ela', await page.locator('text=Sem rede').count() > 0)
  if (await page.locator('.board').count()) await goBack(page, 'para as pastas')
  const shown = await page.evaluate(() => fetch(location.pathname).then((r) => r.text()))
  check('mostra a versão atual', shown.replaceAll('\r\n', '\n') === latest, `${shown.length} ${latest.length}`)
  await page.click('[aria-label="Nova pasta"]')
  await page.fill('dialog input', 'Ideias')
  await page.click('text=Criar pasta')
  await page.waitForSelector('.board')
  await page.waitForTimeout(700)
  await page.click('[aria-label="Novo post-it"]')
  await page.waitForFunction(() => document.activeElement.tagName === 'TEXTAREA')
  await page.keyboard.type('Olá Windows')
  await page.click('[aria-label="Adicionar etiqueta"]')
  await page.waitForTimeout(500)
  await page.keyboard.type('Urgente')
  await page.keyboard.press('Enter')
  check('tem etiquetas', (await page.locator('.tag').innerText()) === 'Urgente')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(1200)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1))
  screen('aberta.png')
  launch()
  await sleep(2500)
  check('segunda abertura usa a mesma janela', count() === 1, count())
  await close(browser)

  ;({ browser, page } = await open())
  await page.waitForTimeout(800)
  if (await page.locator('.home').count()) await page.locator('.folders a', { hasText: 'Ideias' }).click()
  await page.waitForSelector('.note-title')
  check('guarda as notas', (await page.locator('.note-title').first().innerText()) === 'Olá Windows')
  const context = browser.contexts()[0]
  await goBack(page, 'normal')
  await page.locator('.folders a', { hasText: 'Ideias' }).click()
  await page.waitForSelector('.note-title')
  await page.waitForTimeout(700)
  await page.reload()
  await page.waitForSelector('.note-title')
  await page.waitForTimeout(700)
  await goBack(page, 'depois de recarregar')
  await page.locator('.folders a', { hasText: 'Ideias' }).click()
  await page.waitForSelector('.note-title')
  await page.waitForTimeout(700)
  await context.setOffline(true)
  await page.reload()
  await page.waitForSelector('.note-title', { timeout: 10000 })
  check('abre sem internet', true)
  await page.waitForTimeout(700)
  await goBack(page, 'sem internet')
  await context.setOffline(false)
  const downloads = path.join(process.env.USERPROFILE, 'Downloads')
  const copies = () => (fs.existsSync(downloads) ? fs.readdirSync(downloads) : []).filter((f) => /^post-its-.*\.json$/.test(f))
  await close(browser)

  // Sem o Playwright, que desvia as transferências para uma pasta sua.
  launch()
  let target
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(500)
    target = await fetch('http://127.0.0.1:9222/json/list').then((r) => r.json()).then((l) => l.find((t) => t.type === 'page'), () => undefined)
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => (socket.onopen = r))
  await sleep(3000)
  socket.send(JSON.stringify({
    id: 1,
    method: 'Runtime.evaluate',
    params: { userGesture: true, expression: "[...document.querySelectorAll('.menu button')].find((b) => b.textContent.includes('Exportar')).click()" },
  }))
  await sleep(3500)
  screen('exportar.png')
  check('exporta para Transferências', copies().length === 1, copies().join())
  socket.close()
}
main()
  .catch((e) => {
    check('sem erros', false, e.stack)
    try { screen('erro.png') } catch {}
  })
  .finally(() => process.exit())
