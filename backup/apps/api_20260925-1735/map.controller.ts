import { Controller, Get, Query } from '@nestjs/common';
import { MapService } from './map.service.js';

@Controller()
export class MapController {
    constructor(private readonly mapService: MapService) { }

    @Get('map')
    getMap(): any {
        return this.mapService.getMap();
    }

    /**
     * Proxy Goong Directions API.
     * GET /directions?origin=lat,lng&destination=lat,lng&vehicle=bike
     */
    @Get('directions')
    async getDirections(
        @Query('origin') origin: string,
        @Query('destination') destination: string,
        @Query('vehicle') vehicle = 'bike',
    ): Promise<any> {
        return this.mapService.getDirections(origin, destination, vehicle);
    }
}
