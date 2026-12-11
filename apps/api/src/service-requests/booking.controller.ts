import { Body, Controller, Get, Query, Headers, Inject, Param, Post, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { BookingService } from './booking.service.js';
import { BookingGateway } from './booking.gateway.js';
import { BookingPushService } from './booking-push.service.js';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy.js';
import { IsObject, IsUUID, IsBoolean, IsString, MaxLength, IsInt, Min, Max, Matches } from 'class-validator';
class CommandBody { @IsObject() command: Record<string, unknown> }
class AssessmentBody {
 @IsUUID() requestId:string;
 @IsUUID() responsibleId:string;
 @IsBoolean() qualified:boolean;
 @IsBoolean() applyRestriction:boolean;
 @IsString() @MaxLength(1000) reason:string;
}
class PolicyBody { @IsObject() policy: import('./domain/booking.js').BookingPolicy; }
class ConfigurationBody { @IsInt() @Min(1) @Max(100) capacity:number; @IsBoolean() enabled:boolean; }
class RevocationBody { @IsString() @MaxLength(1000) reason:string; }
class DeviceBody { @Matches(/^[A-Za-z0-9_-]{22}$/) fid: string; }
@Controller('connections')
@UseGuards(JwtAuthGuard)
export class BookingController {
 constructor(@Inject(BookingService) private readonly booking: BookingService, @Inject(BookingGateway) private readonly gateway: BookingGateway, @Inject(BookingPushService) private readonly push: BookingPushService) {}
 @Post('push-devices/register') async registerPush(@CurrentUser() user: AuthenticatedUser, @Body() body: DeviceBody) {
  await this.push.register(user.id, body.fid, user.sessionId);
  return { registered: true };
 }
 @Post('push-devices/revoke') async revokePush(@CurrentUser('id') actor: string, @Body() body: DeviceBody) {
  await this.push.revoke(actor, body.fid);
  return { registered: false };
 }
 @Post('admin/assess') assess(@CurrentUser('id') actor:string,@Headers('idempotency-key') key:string,@Body() body:AssessmentBody){return this.booking.assess(actor,key,body);}
 @Post('admin/restrictions/:id/revoke') revoke(@CurrentUser('id') actor:string,@Param('id',new ParseUUIDPipe()) id:string,@Body() body:RevocationBody){return this.booking.revoke(actor,id,body.reason);}
 @Post('admin/policy') policy(@CurrentUser('id') actor:string,@Body() body:PolicyBody){return this.booking.configurePolicy(actor,body.policy);}
 @Get('admin/history') adminHistory(@CurrentUser('id') actor:string,@Query('source') source?:string,@Query('status') status?:string,@Query('search') search?:string,@Query('page') page?:string,@Query('pageSize') pageSize?:string){return this.booking.adminHistory(actor,{source,status,search,page:page?Number(page):undefined,pageSize:pageSize?Number(pageSize):undefined});}
 @Get('admin/history/:source/:id') adminHistoryDetail(@CurrentUser('id') actor:string,@Param('source') source:'request'|'session',@Param('id',new ParseUUIDPipe()) id:string){return this.booking.adminHistoryDetail(actor,source,id);}
 @Get('configuration') configuration(@CurrentUser('id') actor:string){return this.booking.configuration(actor);}
 @Post('services/:id/configuration') configure(@CurrentUser('id') actor:string,@Param('id',new ParseUUIDPipe()) id:string,@Body() body:ConfigurationBody){return this.booking.configure(actor,id,body);}
 @Get() snapshot(@CurrentUser('id') actor:string,@Query('radarKm') radarKm?:string) { return this.booking.snapshot(actor,radarKm); }
 @Get(':id/positions') positions(@CurrentUser('id') actor:string,@Param('id',new ParseUUIDPipe()) id:string) { return this.booking.positions(actor,id); }
 @Post('commands') async command(@CurrentUser('id') actor:string,@Headers('idempotency-key') key:string,@Body() body:CommandBody) {
  const result=await this.booking.command(actor,key,body.command);
  // Payload-free invalidation only. Every snapshot/position read revalidates membership.
  this.gateway.changed(); return result;
 }
}
