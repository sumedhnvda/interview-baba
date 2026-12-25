import { createApp } from '../server/app.ts'

const { app } = createApp({ isVercel: true })

export default app
