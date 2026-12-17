import {ConnectionUpdatesGateway} from './connection-updates.gateway.js';
import {
  Header,
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Query,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ConnectionsService } from './connections.service.js';
@Controller('service-connections')
@UseGuards(JwtAuthGuard)
export class ConnectionsController {
  constructor(
    @Inject(ConnectionsService)
    private readonly connections: ConnectionsService,
    @Inject(ConnectionUpdatesGateway) private readonly updates:ConnectionUpdatesGateway,
  ) {}
  @Header('Cache-Control', 'no-store')
  @Get('capabilities') capabilities(@CurrentUser('id') actor: string) {
    return this.connections.capabilities(actor);
  }
  @Post('admin/policies/:module') configurePolicy(
    @CurrentUser('id') actor: string,
    @Param('module') module: string,
    @Body('policy') policy: unknown,
  ) {
    return this.connections.configurePolicy(actor, module, policy);
  }
  @Header('Cache-Control', 'no-store')
  @Get('services') services(@CurrentUser('id') actor: string) {
    return this.connections.services(actor);
  }
  @Post('services/:id/modules') configure(
    @CurrentUser('id') actor: string,
    @Headers('idempotency-key') key: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.connections.configure(actor, key, id, body);
  }
  @Header('Cache-Control','no-store')
  @Get('mine') mine(@CurrentUser('id') actor: string) {
    return this.connections.mine(actor);
  }
  @Get('discovery') discovery(
    @CurrentUser('id') actor: string,
    @Query('radarKm') radarKm?: string,
  ) {
    return this.connections.discovery(actor, radarKm);
  }
  @Post('commands') async command(
    @CurrentUser('id') actor: string,
    @Headers('idempotency-key') key: string,
    @Body() body: unknown,
  ) {
    const result=await this.connections.command(actor,key,body);
    void this.updates.changed(String(result.id)).catch(()=>{});
    return result;
  }
  @Post('reports') async report(
    @CurrentUser('id') actor: string,
    @Headers('idempotency-key') key: string,
    @Body() body: unknown,
  ) {
    const result = await this.connections.report(actor, key, body);
    void this.updates.changed(String(result.sessionId)).catch(() => {});
    return result;
  }
  @Get('reports/mine') reports(@CurrentUser('id') actor: string, @Query('sessionId') sessionId?: string) {
    return this.connections.reports(actor, false, { sessionId });
  }
  @Get('admin/reports') adminReports(
    @CurrentUser('id') actor: string,
    @Query() query: { page?: string; status?: string; search?: string; kind?: string },
  ) {
    return this.connections.reports(actor, true, query);
  }
  @Post('reports/:id/actions') async reportAction(
    @CurrentUser('id') actor: string,
    @Headers('idempotency-key') key: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    const result = await this.connections.reportCommand(actor, key, id, body);
    void this.updates.changed(String(result.sessionId)).catch(() => {});
    return result;
  }
  @Header('Cache-Control','no-store')
  @Get(':id/positions') positions(
    @CurrentUser('id') actor: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.connections.positions(actor, id);
  }
  @Post(':id/position') async position(
    @CurrentUser('id') actor: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    const result=await this.connections.position(actor,id,body);
    void this.updates.changed(id).catch(()=>{});return result;
  }
  @Post(':id/stop-position') async stopPosition(
    @CurrentUser('id') actor: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    const result=await this.connections.position(actor,id,undefined,true);
    void this.updates.changed(id).catch(()=>{});return result;
  }
  @Header('Cache-Control','no-store')
  @Get(':id') detail(
    @CurrentUser('id') actor: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.connections.detail(actor, id);
  }
}
