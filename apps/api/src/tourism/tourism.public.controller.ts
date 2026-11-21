import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  Header,
} from '@nestjs/common';
import { TourismService } from './tourism.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { UserEntity } from '../auth/entities/user.entity.js';
@Controller('tourism')
export class TourismPublicController {
  constructor(
    @Inject(TourismService) private readonly service: TourismService,
  ) {}
  @Get('places') @Header('Content-Type', 'application/geo+json') places(
    @Query() q: Record<string, unknown>,
  ) {
    return this.service.publicPlaces(q);
  }
  @Get('places/:id') @Header('Content-Type', 'application/geo+json') place(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.publicPlace(id);
  }
  @Get('categories') categories() {
    return this.service.publicCategories();
  }
  @Post('places/:id/reports') @UseGuards(JwtAuthGuard) report(
    @CurrentUser() u: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: unknown,
  ) {
    return this.service.report(u.id, id, b);
  }
  @Get('reports/mine') @UseGuards(JwtAuthGuard) mine(
    @CurrentUser() u: UserEntity,
  ) {
    return this.service.myReports(u.id);
  }
}
