import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { UserEntity } from '../auth/entities/user.entity.js';
import { UserRole } from '../auth/enums/auth.enums.js';
import { TourismService } from './tourism.service.js';
@ApiTags('admin-tourism')
@Controller('admin/tourism')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class TourismController {
  constructor(
    @Inject(TourismService) private readonly service: TourismService,
  ) {}
  @Get('categories') categories(@CurrentUser() u: UserEntity) {
    return this.service.categories(u.id);
  }
  @Post('categories') createCategory(
    @CurrentUser() u: UserEntity,
    @Body() body: unknown,
  ) {
    return this.service.createCategory(u.id, body);
  }
  @Patch('categories/:id') updateCategory(
    @CurrentUser() u: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.service.updateCategory(u.id, id, body);
  }
  @Get('places') list(
    @CurrentUser() u: UserEntity,
    @Query() query: Record<string, unknown>,
  ) {
    return this.service.list(u.id, query);
  }
  @Get('places/:id') get(
    @CurrentUser() u: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(u.id, id);
  }
  @Post('places') create(@CurrentUser() u: UserEntity, @Body() body: unknown) {
    return this.service.create(u.id, body);
  }
  @Put('places/:id') update(
    @CurrentUser() u: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.service.update(u.id, id, body);
  }
  @Patch('places/:id/publication') publication(
    @CurrentUser() u: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.service.publication(u.id, id, body);
  }
  @Post('imports/preview') preview(
    @CurrentUser() u: UserEntity,
    @Body() body: unknown,
  ) {
    return this.service.importPreview(u.id, body);
  }
  @Post('imports') apply(@CurrentUser() u: UserEntity, @Body() body: unknown) {
    return this.service.importApply(u.id, body);
  }
  @Get('reports') reports(
    @CurrentUser() u: UserEntity,
    @Query() query: Record<string, unknown>,
  ) {
    return this.service.reports(u.id, query);
  }
  @Patch('reports/:id') resolve(
    @CurrentUser() u: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.service.resolveReport(u.id, id, body);
  }
}
