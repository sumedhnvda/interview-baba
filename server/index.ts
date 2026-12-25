import { createServer as createHttpServer } from 'node:http'
import express from 'express'
import { createApp } from './app.ts'
import { attachLiveServer } from './live.ts'

const { app, key, ai, model, port } = createApp()

if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  app.use(
    (await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'spa' })).middlewares,
  )
} else app.use(express.static('dist', { dotfiles: 'deny' }))

const server = createHttpServer(app)
attachLiveServer(server, port, key)
server.listen(port, '127.0.0.1', () =>
  console.log('Interview Baba • http://127.0.0.1:' + port, ai ? model : 'BYOK / Local'),
)
