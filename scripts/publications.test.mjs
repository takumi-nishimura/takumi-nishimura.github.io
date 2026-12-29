import test from 'node:test';
import assert from 'node:assert/strict';
import {loadCollection, merge} from './publications.mjs';

const item = {key:'ABCD2345', itemType:'conferencePaper', title:'A study', date:'2026-12-01',
  creators:[{creatorType:'author',firstName:'匠生',lastName:'西村'}],
  conferenceName:'Conference', pages:'1A2-G12', DOI:'https://doi.org/10.1234/example',
  abstractNote:'private', tags:['private'], extra:'private'};

test('use only the regular collection, including paginated results',async () => {
  const data = await loadCollection(async url => {
    assert.equal(url.origin,'http://127.0.0.1:23119');
    const path = url.pathname;
    if (path === '/api/users/0/collections')
      return Response.json([{data:{name:'My Publications',key:'ABCDEF23'}}]);
    assert.equal(path,'/api/users/0/collections/ABCDEF23/items');
    return Response.json([{data:url.searchParams.get('start')==='0'?item:{itemType:'attachment'}}],
      {headers:{'Total-Results':'2'}});
  });
  assert.equal(data.length,2);
  const {papers} = merge([],data);
  assert.deepEqual(papers[0].authors,['西村匠生']);
  assert.equal(papers[0].venue,'Conference');
  assert.equal(papers[0].doi,'10.1234/example');
  assert.doesNotMatch(JSON.stringify(papers),/private|ABCD2345|1A2-G12/);
});

test('preserve manual formatting, retain missing papers and apply later edits',()=>{
  const previous = {year:'2026',title:'A Study',authors:['西村匠生'],venue:'Edited',doi:''};
  const other = {...previous,title:'Another paper'};
  const {papers} = merge([previous,other],[item]);
  assert.equal(papers.length,2);
  assert.equal(papers[0].venue,'Edited');
  assert.equal(papers[0].title,'A Study');
  assert.deepEqual(merge(papers,[item]).papers,papers);
  const changed = merge(papers,[{...item,title:'Revised title',pages:'10-15'}]);
  assert.equal(changed.papers[0].title,'Revised title');
  assert.equal(changed.papers[0].venue,'Conference, pp.10-15');
  assert.deepEqual(changed.papers[1],other);
});

test('reject empty, ambiguous and incomplete sources',async()=>{
  assert.throws(()=>merge([],[]));
  assert.throws(()=>merge([],[item,item]),/Duplicate/);
  assert.throws(()=>merge([],[{...item,creators:[]}]));
  const data = {name:'My Publications',key:'ABCDEF23'};
  await assert.rejects(loadCollection(async()=>Response.json([{data},{data}])),/Expected one/);
  await assert.rejects(loadCollection(async()=>Response.json([],{headers:{'Total-Results':'2'}})),/Incomplete/);
});

test('ignore notes and demos and recognize English author names', () => {
  const english = {...item, creators:[{creatorType:'author',firstName:'Takumi',lastName:'Nishimura'}]};
  const {papers} = merge([], [english, {itemType:'note'}, {itemType:'presentation'},
    {...item, title:'Experience System of Physical Skills with a Collaborative Avatar Robot'}]);
  assert.equal(papers.length,1);
  assert.deepEqual(papers[0].authors,['Takumi Nishimura']);
});
