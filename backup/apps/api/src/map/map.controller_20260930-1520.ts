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

    /**
     * Reverse Geocode: Toạ độ -> Địa chỉ văn bản
     * GET /geocode/reverse?lat=10.0371&lng=105.7882
     */
    @Get('geocode/reverse')
    async reverseGeocode(
        @Query('lat') lat: string,
        @Query('lng') lng: string,
    ): Promise<any> {
        return this.mapService.reverseGeocode(parseFloat(lat), parseFloat(lng));
    }

    /**
     * Forward Geocode: Địa chỉ văn bản -> Toạ độ
     * GET /geocode/forward?address=...
     */
    @Get('geocode/forward')
    async forwardGeocode(
        @Query('address') address: string,
    ): Promise<any> {
        return this.mapService.forwardGeocode(address);
    }

    /**
     * Place Autocomplete: Gợi ý tìm kiếm địa chỉ
     * GET /places/autocomplete?input=...&location=lat,lng
     */
    @Get('places/autocomplete')
    async placeAutocomplete(
        @Query('input') input: string,
        @Query('location') location?: string,
    ): Promise<any> {
        return this.mapService.placeAutocomplete(input, location);
    }

    /**
     * Place Detail: Lấy toạ độ từ place_id gợi ý
     * GET /places/detail?place_id=...
     */
    @Get('places/detail')
    async placeDetail(
        @Query('place_id') placeId: string,
    ): Promise<any> {
        return this.mapService.placeDetail(placeId);
    }
}
