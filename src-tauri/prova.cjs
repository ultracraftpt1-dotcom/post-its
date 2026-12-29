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

  // Primeiro sem nada de especial, tal como em casa.
  launch()
  await sleep(7000)
  screen('normal.png')
  check('abre uma janela', ps('(Get-Process post-its).MainWindowTitle') === 'Post-its')
  ps('(Get-Process post-its).CloseMainWindow()')
  await sleep(2500)
  debug()

  let { browser, page } = await open()
  await page.click('[aria-label="Nova pasta"]')
  await page.fill('dialog input', 'Ideias')
  await page.click('text=Criar pasta')
  await page.waitForSelector('.board')
  await page.waitForTimeout(700)
  await page.click('[aria-label="Novo post-it"]')
  await page.keyboard.type('Olá Windows')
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
  if (await page.locator('.home').count()) await page.locator('.folders a').first().click()
  await page.waitForSelector('.note-title')
  check('guarda as notas', (await page.locator('.note-title').first().innerText()) === 'Olá Windows')
  const context = browser.contexts()[0]
  await context.setOffline(true)
  await page.reload()
  await page.waitForSelector('.note-title', { timeout: 10000 })
  check('abre sem internet', true)
  await context.setOffline(false)

  await page.click('.back')
  await page.waitForSelector('.home')
  await page.waitForTimeout(700)
  const downloads = path.join(process.env.USERPROFILE, 'Downloads')
  const copies = () => (fs.existsSync(downloads) ? fs.readdirSync(downloads) : []).filter((f) => /^post-its-.*\.json$/.test(f))
  await page.click('[aria-label="Mais opções"]')
  await page.waitForTimeout(400)
  await page.click('text=Exportar cópia de tudo')
  await sleep(2500)
  screen('exportar.png')
  check('exporta para Transferências', copies().length === 1, copies().join())
  await close(browser)
}
main()
  .catch((e) => {
    check('sem erros', false, e.stack)
    try { screen('erro.png') } catch {}
  })
  .finally(() => process.exit())
