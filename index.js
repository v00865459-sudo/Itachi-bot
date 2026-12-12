const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, downloadContentFromMessage } = require('@whiskeysockets/baileys')
const http = require('http')
const fs = require('fs')

const OWNER = 'Pérez 👹'
const NUMERO = '18298890891'

http.createServer((req,res)=>res.end('Bot Activo')).listen(process.env.PORT || 10000)

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./session')
  const sock = makeWASocket({ auth: state, logger: { level: 'silent' }, printQRInTerminal: false })
  sock.ev.on('creds.update', saveCreds)

  // PEDIR CODIGO CON ESPERA - ESTE ES EL ARREGLO
  if (!state.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(NUMERO)
        console.log('=== TU CODIGO ES: ' + code + ' ===')
      } catch(e) {
        console.log('Reintentando codigo... ' + e.message)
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
    const from = m.key.remoteJid
    const body = m.message.conversation || m.message.extendedTextMessage?.text || ''
    if (!body.startsWith('.')) return
    const parts = body.slice(1).trim().split(' ')
    const comando = parts[0].toLowerCase()
    const isGroup = from.endsWith('@g.us')
    let isAdmin = false
    if (isGroup) {
      try {
        const meta = await sock.groupMetadata(from)
        const part = meta.participants.find(p => p.id === m.key.participant)
        isAdmin = part?.admin === 'admin' || part?.admin === 'superadmin'
      } catch {}
    }
    if (!isGroup) isAdmin = true

    if (comando === 'menu') {
      let txt = `*🤖 MENU ITACHI BOT*\n\n👹 *Owner:* Pérez 👹\n👹 *Dueño:* Pérez 👹\n👑 *Creador:* Pérez 👹\n\n• .menu\n• .owner\n• .setfoto (responde a una foto)\n• .solo-admin\n• .todos-hablan\n• .kick @alguien\n• .antilink on / off\n• .s\n• .play2 nombre`
      if (fs.existsSync('./menu.jpg')) {
        await sock.sendMessage(from, { image: fs.readFileSync('./menu.jpg'), caption: txt }, { quoted: m })
      } else {
        await sock.sendMessage(from, { text: txt }, { quoted: m })
      }
    }
    if (comando === 'owner' || comando === 'creador' || comando === 'dueño') {
      await sock.sendMessage(from, { text: '👹 *Owner:* Pérez 👹\n👹 *Dueño:* Pérez 👹\n👑 *Creador:* Pérez 👹' }, { quoted: m })
    }
    if (comando === 'setfoto') {
      let q = m.message?.extendedTextMessage?.contextInfo?.quotedMessage
      let img = q?.imageMessage
      if (!img) return sock.sendMessage(from, { text: 'Responde a una foto con .setfoto 📸' }, { quoted: m })
      try {
        let stream = await downloadContentFromMessage(img, 'image')
        let chunks = []
        for await (let c of stream) chunks.push(c)
        fs.writeFileSync('./menu.jpg', Buffer.concat(chunks))
        await sock.sendMessage(from, { text: '✅ Foto del menú cambiada. Manda .menu' }, { quoted: m })
      } catch(e) { await sock.sendMessage(from, { text: 'No pude guardar la foto.' }, { quoted: m }) }
    }
    if (comando === 'solo-admin') {
      if (!isAdmin) return sock.sendMessage(from, { text: 'Solo admins.' }, { quoted: m })
      await sock.groupSettingUpdate(from, 'announcement')
      await sock.sendMessage(from, { text: '🔒 Solo admins pueden hablar.' }, { quoted: m })
    }
    if (comando === 'todos-hablan') {
      if (!isAdmin) return sock.sendMessage(from, { text: 'Solo admins.' }, { quoted: m })
      await sock.groupSettingUpdate(from, 'not_announcement')
      await sock.sendMessage(from, { text: '🔓 Ya todos pueden hablar.' }, { quoted: m })
    }
    if (comando === 'kick') {
      if (!isAdmin) return sock.sendMessage(from, { text: 'Solo admins.' }, { quoted: m })
      let mention = m.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
      if (!mention) return sock.sendMessage(from, { text: 'Menciona a quien quieres sacar. Ej: .kick @alguien' }, { quoted: m })
      await sock.groupParticipantsUpdate(from, [mention], 'remove')
      await sock.sendMessage(from, { text: 'Sacado ✅' }, { quoted: m })
    }
    if (comando === 'antilink') {
      if (!isAdmin) return sock.sendMessage(from, { text: 'Solo admins.' }, { quoted: m })
      let arg = parts[1]
      global.antilink = arg === 'on'
      await sock.sendMessage(from, { text: arg === 'on' ? 'Antilink prendido ✅' : 'Antilink apagado ❌' }, { quoted: m })
    }
    if (comando === 's' || comando === 'sticker') {
      await sock.sendMessage(from, { text: 'Responde a una foto con .s para sticker (próximamente)' }, { quoted: m })
    }
    if (comando === 'play2') {
      let q = body.slice(6).trim()
      if (!q) return sock.sendMessage(from, { text: 'Escribe .play2 + nombre. Ej: .play2 Karol G' }, { quoted: m })
      await sock.sendMessage(from, { text: `Buscando: ${q}... 🎵` }, { quoted: m })
    }
  })
}
start()