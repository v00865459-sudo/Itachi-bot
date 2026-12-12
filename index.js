const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, downloadContentFromMessage } = require('@whiskeysockets/baileys')
const http = require('http')
const fs = require('fs')

const NUMERO = '18298890891'

http.createServer((req,res)=>res.end('Bot Activo')).listen(process.env.PORT || 10000)

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./session2')
  const sock = makeWASocket({ auth: state, logger: { level: 'silent' }, printQRInTerminal: false })
  sock.ev.on('creds.update', saveCreds)

  if (!state.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(NUMERO)
        console.log('=== TU CODIGO ES: ' + code + ' ===')
      } catch(e) {
        console.log('Reintentando codigo...')
        setTimeout(async () => {
          try {
            const code2 = await sock.requestPairingCode(NUMERO)
            console.log('=== TU CODIGO ES: ' + code2 + ' ===')
          } catch(e2) { console.log('No se pudo: ' + e2.message) }
        }, 5000)
      }
    }, 3000)
  }

  sock.ev.on('connection.update', (u) => {
    const { connection, lastDisconnect } = u
    if (connection === 'close') {
      let reason = lastDisconnect?.error?.output?.statusCode
      if (reason !== DisconnectReason.loggedOut) setTimeout(start, 3000)
    }
    if (connection === 'open') console.log('✅ Vinculado')
  })

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const m = messages[0]
    if (!m.message || m.key.fromMe) return
    const from = m.key