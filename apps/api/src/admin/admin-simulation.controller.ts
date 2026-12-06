import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  IsArray,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { UserRole } from '../auth/enums/auth.enums.js';
import { AdminSimulationService } from './admin-simulation.service.js';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy.js';
class PointDto {
  @IsLatitude() lat: number;
  @IsLongitude() lng: number;
}
class StatusDto {
  @IsIn(['AVAILABLE', 'BUSY', 'PAUSED', 'OFFLINE', 'ACTIVE', 'LOCKED'])
  status: string;
}
class BulkServiceStatusDto {
  @IsIn(['AVAILABLE', 'OFFLINE'])
  status: 'AVAILABLE' | 'OFFLINE';
}
class MotionDto {
  @IsOptional() @IsIn(['configured', 'manual', 'published']) mode?:
    'configured' | 'manual' | 'published';
  @IsNumber() @Min(1) @Max(100) speedKmh: number;
  @IsIn(['bike', 'car', 'boat']) vehicle: string;
  @IsOptional() @IsArray() waypoints?: PointDto[];
}
class MotionActionDto {
  @IsIn(['pause', 'resume', 'stop']) action: string;
  @IsOptional() @IsNumber() @Min(1) @Max(100) speedKmh?: number;
}
@Controller('admin/simulation')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminSimulationController {
  constructor(
    @Inject(AdminSimulationService)
    private readonly simulation: AdminSimulationService,
  ) {}
  @Get() list() {
    return this.simulation.list();
  }
  @Post('start') start(@CurrentUser() actor: AuthenticatedUser) {
    return this.simulation.start(actor);
  }
  @Post('heartbeat') heartbeat(@CurrentUser() actor: AuthenticatedUser) {
    return this.simulation.heartbeat(actor);
  }
  @Post('stop') stop(@CurrentUser() actor: AuthenticatedUser) {
    return this.simulation.stop(actor);
  }
  @Post('users/:id/position') userPosition(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() p: PointDto,
  ) {
    return this.simulation.position(actor, 'user', id, p);
  }
  @Post('services/:id/position') servicePosition(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() p: PointDto,
  ) {
    return this.simulation.position(actor, 'service', id, p);
  }
  @Post('users/:id/reset') resetUser(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.simulation.resetPoint(actor, 'user', id);
  }
  @Post('services/:id/reset') resetService(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.simulation.resetPoint(actor, 'service', id);
  }
  @Post('services/bulk-status') bulkServiceStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() p: BulkServiceStatusDto,
  ) {
    return this.simulation.bulkServiceStatus(actor, p.status);
  }
  @Post('services/:id/status') serviceStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() p: StatusDto,
  ) {
    return this.simulation.serviceStatus(actor, id, p.status);
  }
  @Post('users/:id/status') userStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() p: StatusDto,
  ) {
    return this.simulation.accountStatus(actor, id, p.status);
  }
  @Post('services/:id/motion') motion(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() p: MotionDto,
  ) {
    return this.simulation.startMotion(
      actor,
      id,
      p.speedKmh,
      p.vehicle,
      p.waypoints,
      p.mode,
    );
  }
  @Post('services/:id/motion/action') motionAction(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() p: MotionActionDto,
  ) {
    return this.simulation.motionAction(actor, id, p.action, p.speedKmh);
  }
}
