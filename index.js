require('http').createServer((req,res)=>res.end('Bot online')).listen(process.env.PORT||3000);const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
  downloadMediaMessage
} = require('@whiskeysockets/baileys')
const pino = require('pino')
const readline = require('readline')
const fs = require('fs')
const axios = require('axios')
const moment = require('moment-timezone')
const yts = require('yt-search')
const ytdl = require('@distube/ytdl-core')

let numeroGlobal = ''
let codigoPedido = false

const configPath = './config.json'
let config = { canal: 'No configurado', foto: 'No configurada' }
if (fs.existsSync(configPath)) {
  try { config = JSON.parse(fs.readFileSync(configPath, 'utf8')) } catch(e) {}
}

function guardarConfig() {
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2))
}

function preguntar(texto) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise(res => rl.question(texto, r => { rl.close(); res(r) }))
}

function getHoraRD() {
  return moment().tz('America/Santo_Domingo').format('hh:mm A')
}
function getFechaRD() {
  return moment().tz('America/Santo_Domingo').format('DD/MM/YYYY')
}

async function iniciar() {
  const { state, saveCreds } = await useMultiFileAuthState('sesion')

  if (!state.creds.registered && !numeroGlobal) {
    let numero = (process.argv[2] || '').replace(/\D/g, '')
    if (numero.length < 10 || numero.length > 15) {
      numero = (await preguntar('📱 Ingresa tu número con código de país (ej. 18298890891): ')).replace(/\D/g, '')
    }
    if (numero.length < 10 || numero.length > 15) {
      console.log('❌ Número inválido.')
      process.exit(1)
    }
    numeroGlobal = numero
  }

  const { version } = await fetchLatestBaileysVersion()
  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    browser: Browsers.ubuntu('Chrome')
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async update => {
    const { connection, lastDisconnect, qr } = update

    if (qr && !sock.authState.creds.registered && !codigoPedido) {
      codigoPedido = true
      try {
        const codigo = await sock.requestPairingCode(numeroGlobal)
        console.log('\n🔑 TU CÓDIGO ES: ' + (codigo.match(/.{1,4}/g) || [codigo]).join('-'))
        console.log('\n⚠️ Ponlo RÁPIDO en WhatsApp > Dispositivos vinculados > Vincular con número.')
      } catch (e) {
        codigoPedido = false
        console.log('Error pidiendo código:', e.message)
      }
    }

    if (connection === 'open') {
      console.log('\n✅ ¡Vinculado correctamente! Escribe .menu en el chat para probar.')
    }

    if (connection === 'close') {
      const codigo = lastDisconnect?.error?.output?.statusCode
      if (codigo === DisconnectReason.loggedOut) {
        console.log('Sesión cerrada.')
        process.exit(1)
      }
      codigoPedido = false
      setTimeout(iniciar, 3000)
    }
  })

  sock.ev.on('messages.upsert', async chatUpdate => {
    try {
      const m = chatUpdate.messages[0]
      if (!m.message) return
      
      const from = m.key.remoteJid
      const sender = m.key.participant || m.key.remoteJid
      const isOwner = sender.includes(numeroGlobal) || m.key.fromMe
      
      const texto = m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || ''
      if (!texto) return

      const prefix = texto.startsWith('.') ? '.' : texto.startsWith('#') ? '#' : null
      if (!prefix) return

      const args = texto.slice(1).trim().split(/ +/).slice(1)
      const comando = texto.slice(1).trim().split(/ +/)[0].toLowerCase()

      if (comando === 'menu' || comando === 'help') {
        const menuText = `𝐇𝐚𝐥𝐚 𝐩𝐞𝐫𝐬𝐨𝐧𝐚 𝐦𝐞𝐧𝐜𝐢𝐨𝐧𝐚 @${sender.split('@')[0]}
↠𝐌𝐢 𝐧𝐨𝐦𝐛𝐫𝐞 𝐞𝐬  ITACHI BOT
➳𝐢𝐧𝐟𝐨𝐫𝐦𝐚𝐜𝐢𝐨́𝐧 𝐝𝐞𝐥 𝐛𝐨𝐭
➳prefijos [.] [#]
➳ᴛɪᴘᴏ ʙᴏᴛ ᴘʀᴇᴍɪᴏ
➳ᴄʀᴇᴀᴅᴏʀ no disponible 
➳ʜᴏʀᴀ ${getHoraRD()}
➳ғᴇᴄʜᴀ ${getFechaRD()}
➳ᴠᴇɴᴄᴇ No
➳ɢʀᴜᴘᴏ ᴏғɪᴄɪᴀʟ ${config.canal}
➳ᴄᴀɴᴀʟ ᴏғɪᴄɪᴀʟ ${config.canal}
✪✪✪✪✪✪✪✪✪
𝕄𝕚𝕤 𝕔𝕠𝕞𝕒𝕟𝕕𝕠𝕤 👇👇
✪✪✪✪✪✪

*GENERALES - 1 al 15*
1. .menu - Ver el menú completo
2. .ping - Ver si el bot está vivo
3. .info - Info del bot
4. .owner - Ver al creador
5. .hora - Hora en RD
6. .fecha - Fecha de hoy
...
*DESCARGAS - 69 al 82*
69. .play [cancion] - Descargar música
70. .play2 [cancion] - Descargar video
...
*SOLO OWNER / DUEÑO - 111 al 118*
111. .owner menu - Menú de dueño
...`

        await sock.sendMessage(from, { text: menuText, mentions: [sender] }, { quoted: m })
      }

      if (comando === 'ping') {
        await sock.sendMessage(from, { text: '🏓 Pong! El bot está activo.' }, { quoted: m })
      }

      if (comando === 'hora') {
        await sock.sendMessage(from, { text: `🕒 Hora en RD: ${getHoraRD()}` }, { quoted: m })
      }

      if (comando === 'fecha') {
        await sock.sendMessage(from, { text: `📅 Fecha de hoy: ${getFechaRD()}` }, { quoted: m })
      }

      if (comando === 'info') {
        await sock.sendMessage(from, { text: `🤖 *ITACHI BOT*\nEstado: Activo ✅\nPrefijos: . / #\nCanal: ${config.canal}` }, { quoted: m })
      }

      // --- SETFOTO ARREGLADO ---
      if (comando === 'setfoto' || comando === 'setpp') {
        if (!isOwner) return sock.sendMessage(from, { text: '❌ Solo el dueño puede usar esto.' })
        
        try {
          const quotedInfo = m.message.extendedTextMessage?.contextInfo;
          const quotedMsg = quotedInfo?.quotedMessage;

          if (quotedMsg && quotedMsg.imageMessage) {
            await sock.sendMessage(from, { text: '⏳ Actualizando foto de perfil...' }, { quoted: m })
            
            const fakeMsg = {
              key: { remoteJid: from, id: quotedInfo.stanzaId, participant: quotedInfo.participant, fromMe: false },
              message: quotedMsg
            }
            
            const buffer = await downloadMediaMessage(fakeMsg, 'buffer', {}, { logger: pino({ level: 'silent' }) })
            await sock.updateProfilePicture(sock.user.id, buffer)
            await sock.sendMessage(from, { text: '✅ Foto de perfil actualizada correctamente.' }, { quoted: m })
            return;
          }

          if (m.message.imageMessage) {
            await sock.sendMessage(from, { text: '⏳ Actualizando foto de perfil...' }, { quoted: m })
            const buffer = await downloadMediaMessage(m, 'buffer', {}, { logger: pino({ level: 'silent' }) })
            await sock.updateProfilePicture(sock.user.id, buffer)
            await sock.sendMessage(from, { text: '✅ Foto de perfil actualizada correctamente.' }, { quoted: m })
            return;
          }

          const url = args[0]
          if (!url) return sock.sendMessage(from, { text: '❌ Uso: Responde a una imagen con .setfoto' })
          
          await sock.updateProfilePicture(sock.user.id, { url })
          config.foto = url
          guardarConfig()
          await sock.sendMessage(from, { text: '✅ Foto de perfil actualizada correctamente.' }, { quoted: m })
          
        } catch (e) {
          console.log('Error setfoto:', e)
          await sock.sendMessage(from, { text: '❌ Error al cambiar la foto. Responde a la imagen.' })
        }
      }

      if (comando === 'setcanal') {
        if (!isOwner) return sock.sendMessage(from, { text: '❌ Solo el dueño puede usar esto.' })
        const link = args[0]
        if (!link) return sock.sendMessage(from, { text: '❌ Uso: .setcanal https://whatsapp.com/channel/xxxx' })
        config.canal = link
        guardarConfig()
        await sock.sendMessage(from, { text: `✅ Canal oficial actualizado a: ${link}` }, { quoted: m })
      }

      // --- PLAY (AUDIO) ARREGLADO ---
      if (comando === 'play' || comando === 'ytmp3') {
        const query = args.join(' ')
        if (!query) return sock.sendMessage(from, { text: '❌ Escribe el nombre de la canción.' })
        await sock.sendMessage(from, { text: '⏳ Buscando y descargando audio...' }, { quoted: m })
        try {
          let url = query;
          if (!ytdl.validateURL(query)) {
            const search = await yts(query);
            if (!search.videos.length) throw new Error('No encontrado');
            url = search.videos[0].url;
          }
          const info = await ytdl.getInfo(url);
          const stream = ytdl(url, { filter: 'audioonly', quality: 'highestaudio' });
          
          await sock.sendMessage(from, { 
            audio: { stream }, 
            mimetype: 'audio/mp4', 
            fileName: info.videoDetails.title + '.mp3' 
          }, { quoted: m })
        } catch (e) {
          console.log(e)
          await sock.sendMessage(from, { text: '❌ Error al descargar. Intenta de nuevo.' })
        }
      }

    // --- SOLO ADMINS ---
if (comando === 'solo-admin') {
  await sock.groupSettingUpdate(from, 'announcement')
  await sock.sendMessage(from, { text: '🔒 Solo admins pueden hablar ahora.' }, { quoted: m })
}
if (comando === 'todos-hablan') {
  await sock.groupSettingUpdate(from, 'not_announcement')
  await sock.sendMessage(from, { text: '🔓 Ya todos pueden hablar.' }, { quoted: m })
}
if (comando === 'kick') {
  let target = m.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
  if (!target) return sock.sendMessage(from, { text: 'Menciona a quien quieres sacar. Ej: .kick @alguien' }, { quoted: m })
  await sock.groupParticipantsUpdate(from, [target], 'remove')
  await sock.sendMessage(from, { text: 'Sacado ✅' }, { quoted: m })
} // --- SETFOTO MENU ---
if (comando === 'setfoto') {
  let q = m.message?.extendedTextMessage?.contextInfo?.quotedMessage
  let img = q?.imageMessage
  if (!img) return sock.sendMessage(from, { text: 'Responde a una foto con .setfoto para ponerla de menú 📸' }, { quoted: m })
  try {
    let buffer = await downloadContentFromMessage(img, 'image')
    let chunks = []
    for await (let c of buffer) chunks.push(c)
    let final = Buffer.concat(chunks)
    require('fs').writeFileSync('./menu.jpg', final)
    await sock.sendMessage(from, { text: '✅ Foto del menú cambiada. Manda .menu para verla.' }, { quoted: m })
  } catch(e) {
    await sock.sendMessage(from, { text: 'No pude guardar la foto, intenta de nuevo.' }, { quoted: m })
  }
} // --- PLAY2 (VIDEO) ARREGLADO ---
      if (comando === 'play2' || comando === 'ytmp4') {
        const query = args.join(' ')
        if (!query) return sock.sendMessage(from, { text: '❌ Escribe el nombre del video.' })
        await sock.sendMessage(from, { text: '⏳ Buscando y descargando video...' }, { quoted: m })
        try {
          let url = query;
          if (!ytdl.validateURL(query)) {
            const search = await yts(query);
            if (!search.videos.length) throw new Error('No encontrado');
            url = search.videos[0].url;
          }
          const info = await ytdl.getInfo(url);
          const stream = ytdl(url, { filter: 'videoandaudio', quality: 'highest' });
          
          await sock.sendMessage(from, { 
            video: { stream }, 
            caption: `✅ ${info.videoDetails.title}` 
          }, { quoted: m })
        } catch (e) {
          console.log(e)
          await sock.sendMessage(from, { text: '❌ Error al descargar video.' })
        }
      }

    } catch (err) {
      console.log('Error procesando mensaje:', err)
    }
  })
}

iniciar()
