/** Invoked against Task189 disposable PostgreSQL; never main DB. */
import assert from 'node:assert/strict';
import { AdminAnalyticsService } from '../../apps/api/dist/admin/admin-analytics.service.js';
export async function checkAdminAnalytics(db){
 await db.query(`ALTER TABLE users ADD COLUMN created_at timestamptz DEFAULT clock_timestamp();
 ALTER TABLE services ADD COLUMN approval_status text DEFAULT 'APPROVED', ADD COLUMN deleted_at timestamptz, ADD COLUMN created_at timestamptz DEFAULT clock_timestamp();
 CREATE TABLE service_profiles(id uuid DEFAULT gen_random_uuid(),service_id uuid,status text,created_at timestamptz DEFAULT clock_timestamp());
 CREATE TABLE service_categories(id uuid DEFAULT gen_random_uuid(),is_active boolean,created_at timestamptz DEFAULT clock_timestamp());
 CREATE TABLE service_types(id uuid DEFAULT gen_random_uuid(),is_active boolean);
 CREATE TABLE config_modules(id uuid DEFAULT gen_random_uuid(),is_active boolean);
 INSERT INTO service_profiles(service_id,status) SELECT id,'PENDING' FROM services;
 INSERT INTO service_types(is_active) VALUES(true),(false);
 INSERT INTO config_modules(is_active) VALUES(true);`);
 const analytics=new AdminAnalyticsService(db);
 const users=await analytics.get('users',7);
 assert.equal(users.cards[0].daily.length,7);
 assert.equal(users.cards[0].total,4);
 assert.equal(users.cards[0].daily.reduce((n,d)=>n+d.count,0),4);
 const services=await analytics.get('services',30);
 assert.equal(services.cards.find(c=>c.key==='profiles').total,1);
 await db.query("UPDATE services SET approval_status='PENDING'");
 assert.equal((await analytics.get('services',7)).cards.find(c=>c.key==='profiles').total,0,'new service profile is not counted twice');
 const catalog=await analytics.get('catalog',7);
 assert.equal(catalog.cards.find(c=>c.key==='types').total,2);
 assert.equal(catalog.cards.find(c=>c.key==='types').hasTimeline,false);
 const tourism=await analytics.get('tourism',7);assert.equal(tourism.cards[0].available,false);assert.equal(tourism.cards[0].total,null);
 const requests=await analytics.get('requests',7);assert.equal(requests.cards[0].daily.length,7);
 console.log('PASS: Admin analytics PostgreSQL aggregates, date series, missing schema, undated sources and pending profile deduplication');
}
