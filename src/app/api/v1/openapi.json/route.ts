import { OpenAPIGenerator } from '@orpc/openapi'
import { ZodToJsonSchemaConverter } from '@orpc/zod/zod4'
import { router } from '@/server/api'

const generator = new OpenAPIGenerator({ schemaConverters: [new ZodToJsonSchemaConverter()] })

export async function GET() {
  return Response.json(
    await generator.generate(router, {
      info: { title: 'Komponentenkatalog', version: '1' },
      servers: [{ url: '/api/v1' }],
    }),
  )
}
