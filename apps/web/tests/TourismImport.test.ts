import { expect, it } from 'vitest'
import { parseCSV, readTourismFile } from '../../admin/src/utils/tourism-import'
it('preserves Vietnamese, escaped quotes, quoted commas/newlines and BOM headers',()=>{
 expect(parseCSV('\uFEFFname,description\r\n"Bến Ninh Kiều","Có ""dấu nháy"",\nđịa điểm"')).toEqual([{name:'Bến Ninh Kiều',description:'Có "dấu nháy",\nđịa điểm'}])
})
it.each(['name,\na,b','name,name\na,b','name\na,b','name\n"unclosed','name\n"a"oops','name\na"b"'])('rejects ambiguous or destructive CSV input %s',input=>expect(()=>parseCSV(input)).toThrow())
it('pads omitted trailing cells without silently discarding extra cells',()=>expect(parseCSV('name,address\nBến Ninh Kiều')).toEqual([{name:'Bến Ninh Kiều',address:''}]))
const file=(data:unknown)=>({size:100,name:'places.json',text:async()=>JSON.stringify(data)} as File)
it.each([null,[null],{type:'FeatureCollection',features:{}},{type:'FeatureCollection',features:[null]}])('rejects malformed JSON/GeoJSON clearly',async data=>{
 await expect(readTourismFile(file(data))).rejects.toThrow()
})
it('maps GeoJSON point coordinates in longitude/latitude order',async()=>{
 expect(await readTourismFile(file({type:'FeatureCollection',features:[{id:'place',properties:{name:'Bến Ninh Kiều'},geometry:{type:'Point',coordinates:[105.78,10.03]}}]}))).toEqual([{id:'place',name:'Bến Ninh Kiều',longitude:105.78,latitude:10.03}])
})
