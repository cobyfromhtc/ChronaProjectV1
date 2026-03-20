const { app, BrowserWindow } = require('electron')
const path = require('path')

// Disable hardware acceleration for better compatibility
app.disableHardwareAcceleration()

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true
    },
    title: 'Chrona',
    show: false, // Don't show until ready
    icon: path.join(__dirname, '../public/logo.png')
  })

  // Show window when ready to avoid visual flash
  win.once('ready-to-show', () => {
    win.show()
  })

  // Load the Next.js app
  win.loadURL('http://localhost:3000')

  // Open DevTools in development (optional - uncomment if needed)
  // win.webContents.openDevTools()
}

// Wait for Electron to be ready
app.whenReady().then(() => {
  createWindow()

  // On macOS, recreate window when dock icon is clicked
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

// Quit the app when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// Handle certificate errors (for development)
app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
  // Allow localhost certificates in development
  if (url.startsWith('http://localhost:')) {
    event.preventDefault()
    callback(true)
  } else {
    callback(false)
  }
})