import { Body, Controller, Delete, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { INSTRUCTIONS } from './guide';
import { McpService } from './mcp.service';
import { TOOLS } from './tools';

/** Versions du protocole comprises, la plus récente d'abord */
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];

/** MCP « Streamable HTTP » sans session : une requête, une réponse JSON. ponytail: écrit à la main, passer au SDK officiel s'il faut du flux ou des sessions */
@Controller('mcp')
@ApiExcludeController()
export class McpController {
  constructor(private readonly mcp: McpService) { }

  @Post()
  async handle(@Req() request: Request, @Res() response: Response, @Body() message: any) {
    const access = await this.mcp.accessOf(request.headers.authorization);
    if (!access) return response.status(401).json({ error: 'invalid_key' });

    const { jsonrpc, id, method, params } = message ?? {};
    const reply = (body: object) => response.status(200).json({ jsonrpc: '2.0', id: id ?? null, ...body });
    if (jsonrpc != '2.0' || typeof method != 'string') return reply({ error: { code: -32600, message: 'Invalid Request' } });
    // une notification n'attend pas de réponse
    if (id === undefined) return response.status(202).end();

    switch (method) {
      case 'initialize': return reply({
        result: {
          protocolVersion: VERSIONS.includes(params?.protocolVersion) ? params.protocolVersion : VERSIONS[0],
          capabilities: { tools: {} }, serverInfo: { name: 'bounsbot', title: "Bouns'Bot", version: '1.0.0' }, instructions: INSTRUCTIONS,
        },
      });
      case 'ping': return reply({ result: {} });
      case 'tools/list': return reply({ result: { tools: TOOLS } });
      case 'tools/call': {
        if (!TOOLS.some(({ name }) => name == params?.name)) return reply({ error: { code: -32602, message: `Unknown tool: ${String(params?.name).slice(0, 50)}` } });
        const { result, error } = await this.mcp.call(access, params.name, params.arguments ?? {});
        return reply({ result: { content: [{ type: 'text', text: error ?? (typeof result == 'string' ? result : JSON.stringify(result ?? { ok: true })) }], ...(error && { isError: true }) } });
      }
      default: return reply({ error: { code: -32601, message: 'Method not found' } });
    }
  }

  /** Pas de flux ouvert par le serveur, ni de session à fermer */
  @Get()
  @Delete()
  @HttpCode(405)
  refuse() {
    return { error: 'method_not_allowed' };
  }
}
