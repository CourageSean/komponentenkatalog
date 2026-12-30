import { connection } from 'next/server'
import { databaseAnswers } from '@/server/health'

export async function GET() {
  await connection()
  return (await databaseAnswers()) ? new Response('ok') : new Response('no database', { status: 503 })
}
