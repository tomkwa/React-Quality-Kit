import { defineConfig } from 'vite'
import { createApi } from '../mock/api.ts'
import { mockApi } from '../mock/plugin.ts'
import app from '../vite.config.ts'
import { answer, contract, createState } from './trials/api.ts'

// The application as it is, with the fake API of the trial screens beside its own one. They work with API_URL too.
export default defineConfig({ ...app, plugins: [mockApi('/api/trials', createApi(contract, createState, answer)), ...(app.plugins ?? [])] })
