import Phaser from 'phaser';
import monsters from '../data/monsters.json';
import items from '../data/items.json';
import quests from '../data/quests.json';
import mapData from '../data/maps.json';
import progression from '../data/progression.json';
import heroBodyIdle from '../../assets/characters/plague-doctor/body-idle.png';
import heroBodyWalk from '../../assets/characters/plague-doctor/body-walk.png';
import heroCapeBackIdle from '../../assets/characters/plague-doctor/cape-back-idle.png';
import heroCapeBackWalk from '../../assets/characters/plague-doctor/cape-back-walk.png';
import heroCapeFrontIdle from '../../assets/characters/plague-doctor/cape-front-idle.png';
import heroCapeFrontWalk from '../../assets/characters/plague-doctor/cape-front-walk.png';
import heroHoodIdle from '../../assets/characters/plague-doctor/hood-idle.png';
import heroHoodWalk from '../../assets/characters/plague-doctor/hood-walk.png';
import skeletonWalk from '../../assets/monsters/skeleton-walk.png';
import zombieWalk from '../../assets/monsters/zombie-walk.png';
import grassTiles from '../../assets/tiles/grass.png';
import dirtTiles from '../../assets/tiles/dirt.png';
import treeCrowns from '../../assets/tiles/treetop.png';

const TILE = mapData.tileSize || 32;
const SAVE_KEY = 'lendas-rpg-save-v2';

export class WorldScene extends Phaser.Scene {
  constructor() {
    super('world');
    this.player = {x:0,y:0,hp:100,maxHp:100,mana:60,maxMana:60,xp:0,level:1};
    this.skills = {sword:10,axe:10,club:10,distance:10,shielding:10,magic:0};
    this.skillTries = {sword:0,axe:0,club:0,distance:0,shielding:0,magic:0};
    this.bag = [{id:'health_potion',count:3},{id:'mana_potion',count:2}];
    this.kills = {};
    this.questAccepted = false;
    this.questDone = false;
    this.mapId = mapData.startMap;
    this.target = null;
    this.panel = '';
    this.moveQueue = [];
    this.moving = false;
    this.lastAttack = 0;
    this.lastSave = 0;
    this.lastPursuit = 0;
    this.joyVector = {x:0,y:0};
  }

  preload() {
    this.load.spritesheet('hero-body-idle',heroBodyIdle,{frameWidth:64,frameHeight:64});
    this.load.spritesheet('hero-body-walk',heroBodyWalk,{frameWidth:64,frameHeight:64});
    this.load.spritesheet('hero-cape-back-idle',heroCapeBackIdle,{frameWidth:64,frameHeight:64});
    this.load.spritesheet('hero-cape-back-walk',heroCapeBackWalk,{frameWidth:64,frameHeight:64});
    this.load.spritesheet('hero-cape-front-idle',heroCapeFrontIdle,{frameWidth:64,frameHeight:64});
    this.load.spritesheet('hero-cape-front-walk',heroCapeFrontWalk,{frameWidth:64,frameHeight:64});
    this.load.spritesheet('hero-hood-idle',heroHoodIdle,{frameWidth:64,frameHeight:64});
    this.load.spritesheet('hero-hood-walk',heroHoodWalk,{frameWidth:64,frameHeight:64});
    this.load.spritesheet('monster-skeleton',skeletonWalk,{frameWidth:64,frameHeight:64});
    this.load.spritesheet('monster-zombie',zombieWalk,{frameWidth:64,frameHeight:64});
    this.load.spritesheet('tile-grass',grassTiles,{frameWidth:32,frameHeight:32});
    this.load.spritesheet('tile-dirt',dirtTiles,{frameWidth:32,frameHeight:32});
    this.load.spritesheet('tree-crown',treeCrowns,{frameWidth:96,frameHeight:112});
  }
  create() {
    this.loadGame();
    this.makeTextures();
    this.createAnimations();
    this.buildMap(this.mapId);
    this.createHud();
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys('W,A,S,D,SPACE,I,B,Q,ONE,TWO');
    this.input.on('pointerdown', p => this.onWorldTap(p));
    this.scale.on('resize', () => this.layoutHud());
    this.events.once('shutdown', () => this.saveGame());
    this.cameras.main.setZoom(1.35);
    this.cameras.main.startFollow(this.hero, true, 0.18, 0.18);
    this.layoutHud();
    this.refreshHud();
  }

  makeTextures() {
    const tile = (key, color, detail) => {
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({x:0,y:0,add:false});
      g.fillStyle(color,1); g.fillRect(0,0,TILE,TILE);
      if (detail === 'grass') {
        g.fillStyle(0x426b3e,1); g.fillRect(4,7,2,2); g.fillRect(22,20,2,2); g.fillRect(13,27,2,2);
      } else if (detail === 'stone') {
        g.lineStyle(1,0x716b60,1); g.strokeRect(1,1,30,30); g.lineBetween(0,16,32,16); g.lineBetween(15,0,15,16); g.lineBetween(23,16,23,32);
      } else if (detail === 'cave') {
        g.fillStyle(0x292725,1); g.fillCircle(8,9,2); g.fillCircle(24,23,3); g.lineStyle(1,0x5b5148,1); g.strokeRect(2,2,28,28);
      } else if (detail === 'water') {
        g.lineStyle(1,0x76a6a4,0.8); g.lineBetween(4,10,20,10); g.lineBetween(12,22,28,22);
      }
      g.generateTexture(key,TILE,TILE); g.destroy();
    };
    tile('grass',0x496b42,'grass');
    tile('path',0x927b5d,'stone');
    tile('wall',0x65584c,'stone');
    tile('floor',0x82796b,'stone');
    tile('cavefloor',0x49443f,'cave');
    tile('water',0x315d68,'water');
    tile('tree',0x294b32,'grass');
    tile('door',0x493326,'stone');
  }

  createAnimations() {
    const directions=['down','left','up','right'],layers=['body','cape-back','cape-front','hood'];
    layers.forEach(layer=>directions.forEach((dir,row)=>this.anims.create({key:'hero-'+layer+'-'+dir,frames:this.anims.generateFrameNumbers('hero-'+layer+'-walk',{start:row*9,end:row*9+8}),frameRate:8,repeat:-1})));
    directions.forEach((dir,row)=>{
      this.anims.create({key:'skeleton-'+dir,frames:this.anims.generateFrameNumbers('monster-skeleton',{start:row*9,end:row*9+8}),frameRate:8,repeat:-1});
      this.anims.create({key:'zombie-'+dir,frames:this.anims.generateFrameNumbers('monster-zombie',{start:row*9,end:row*9+8}),frameRate:8,repeat:-1});
    });
  }

  createHero(x,y) {
    const hero=this.add.container(x,y);
    this.heroParts=['cape-back','body','cape-front','hood'].map(layer=>{const part=this.add.sprite(0,0,'hero-'+layer+'-idle',0).setOrigin(.5,.8);part.layerName=layer;hero.add(part);return part;});
    this.setHeroPose(0,1,false);return hero;
  }

  setHeroPose(dx,dy,walking) {
    if(!this.heroParts)return;
    const dir=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down'),row={down:0,left:1,up:2,right:3}[dir];
    this.heroParts.forEach(part=>{const layer=part.layerName;if(walking){part.setTexture('hero-'+layer+'-walk');part.anims.play('hero-'+layer+'-'+dir,true);}else{part.anims.stop();part.setTexture('hero-'+layer+'-idle',row*2);}});
  }

  buildMap(id, spawnOverride) {
    const data = mapData.maps[id];
    if (!data) return;
    this.mapId = id;
    if (this.mapLayer) this.mapLayer.destroy();
    if (this.actors) this.actors.destroy(true);
    this.mapLayer = this.add.container(0,0);
    this.actors = this.add.container(0,0);
    this.mapWidth = data.width; this.mapHeight = data.height;
    const base=data.kind==='cave'?'tile-dirt':'tile-grass',baseFrame=12;
    for(let y=0;y<data.height;y++)for(let x=0;x<data.width;x++){const t=this.add.image(x*TILE+16,y*TILE+16,base,baseFrame).setOrigin(.5);this.mapLayer.add(t);}
    (data.paths || []).forEach(p => {
      for (let y=p.y;y<p.y+p.height;y++) for (let x=p.x;x<p.x+p.width;x++) this.setTile(x,y,'tile-dirt',12);
    });
    (data.buildings || []).forEach(b => this.drawBuilding(b));
    (data.trees || []).forEach(t => this.drawTree(t.x,t.y));
    (data.stairs || []).forEach(s => this.addLabel(s.x,s.y,'▥',0xe0c58b));
    this.npcs = [];
    (data.npc || []).forEach(n => {
      const npc = this.add.circle(n.x*TILE+16,n.y*TILE+16,10,0xd0ad65).setStrokeStyle(2,0x382b1d);
      const label = this.add.text(n.x*TILE+16,n.y*TILE+27,n.name,{fontSize:'10px',color:'#fff',backgroundColor:'#1b211dcc',padding:2}).setOrigin(.5,0);
      this.actors.add([npc,label]); npc.kind='npc'; npc.data=n; this.npcs.push(npc);
    });
    this.foes = [];
    (data.monsters || []).forEach(m => this.spawnMonster(m));
    const spawn=spawnOverride||(this.savedGrid&&this.savedMapId===id?this.savedGrid:data.spawn);
    this.hero=this.createHero(spawn.x*TILE+16,spawn.y*TILE+16);
    this.hero.setDepth(this.hero.y+20);
    this.actors.add(this.hero);
    this.cameras.main.setBounds(0,0,data.width*TILE,data.height*TILE);
    this.target = null; this.moveQueue=[]; this.refreshHud();
  }

  setTile(x,y,key,frame=0) {
    const at=this.mapLayer.list.find(o=>Math.floor(o.x/TILE)===x&&Math.floor(o.y/TILE)===y);
    if(at)at.setTexture(key,frame);
  }

  drawBuilding(b) {
    const x=b.x*TILE,y=b.y*TILE,w=b.width*TILE,h=b.height*TILE;
    const shadow=this.add.rectangle(x+w/2+4,y+h/2+5,w,h,0x171614,.45);
    const body=this.add.rectangle(x+w/2,y+h/2,w-5,h-5,0x80634b).setStrokeStyle(3,0x382d27);
    const roof=this.add.rectangle(x+w/2,y+12,w+4,24,b.type==='inn'?0x6c3f39:0x5a4540).setStrokeStyle(2,0x302621);
    const door=this.add.rectangle(x+w/2,y+h-18,22,34,0x39251c).setStrokeStyle(2,0x201712);
    this.mapLayer.add([shadow,body,roof,door]);
  }

  drawTree(x,y) {
    const trunk=this.add.rectangle(x*TILE+16,y*TILE+24,7,20,0x63452c);
    const crown=this.add.image(x*TILE+16,y*TILE+9,'tree-crown',0).setOrigin(.5,.35).setScale(.48);
    crown.setDepth(y*TILE+12);this.mapLayer.add([trunk,crown]);
  }

  addLabel(x,y,label,color) {
    const t=this.add.text(x*TILE+16,y*TILE+16,label,{fontSize:'22px',color:'#'+color.toString(16)}).setOrigin(.5);
    this.mapLayer.add(t);
  }

  addGridOverlay(w,h) {
    const g=this.add.graphics().lineStyle(1,0x1b2a1b,.12);
    for(let x=0;x<=w;x++)g.lineBetween(x*TILE,0,x*TILE,h*TILE);
    for(let y=0;y<=h;y++)g.lineBetween(0,y*TILE,w*TILE,y*TILE);
    this.mapLayer.add(g);
  }

  spawnMonster(info) {
    const def=monsters.find(m=>m.id===info.id); if(!def)return;
    const x=info.x*TILE+16,y=info.y*TILE+16,slime=info.id==='slime';
    const sprite=this.add.sprite(0,0,slime?'monster-zombie':'monster-skeleton',0).setOrigin(.5,.78);
    if(slime)sprite.setTint(0x91d36b).setScale(.9);else if(info.id==='rat')sprite.setTint(0xc5a58a).setScale(.72);else sprite.setTint(0xb8c1c9).setScale(1.05);
    sprite.anims.play(slime?'zombie-down':'skeleton-down');
    const label=this.add.text(0,15,def.name,{fontSize:'9px',color:'#fff',backgroundColor:'#182018dd',padding:2}).setOrigin(.5,0);
    const group=this.add.container(x,y,[sprite,label]);group.kind='monster';group.bodySprite=sprite;
    group.data={...def,hp:def.hp,maxHp:def.hp,lastAttack:0,gridX:info.x,gridY:info.y};
    group.gridX=info.x;group.gridY=info.y;this.actors.add(group);this.foes.push(group);
  }

  drawBuildingLabel() {}
  isBlocked(x,y) {
    const data=mapData.maps[this.mapId];
    if(x<0||y<0||x>=data.width||y>=data.height)return true;
    if((data.trees||[]).some(t=>t.x===x&&t.y===y))return true;
    if((data.buildings||[]).some(b=>x>=b.x&&x<b.x+b.width&&y>=b.y&&y<b.y+b.height))return true;
    if(data.kind==='cave' && ((x+y*3)%17===0))return true;
    return false;
  }

  onWorldTap(pointer) {
    if(pointer.y>this.scale.height-105 || pointer.y<58)return;
    const point=this.cameras.main.getWorldPoint(pointer.x,pointer.y);
    const gx=Math.floor(point.x/TILE),gy=Math.floor(point.y/TILE);
    const npc=this.npcs.find(n=>Math.abs(n.data.x-gx)<=1&&Math.abs(n.data.y-gy)<=1);
    const monster=this.foes.find(m=>m.active&&Math.abs(m.gridX-gx)<=1&&Math.abs(m.gridY-gy)<=1);
    if(monster){this.target=monster;this.message='Alvo: '+monster.data.name;this.refreshHud();return;}
    if(npc){this.talkToNpc(npc);return;}
    if(this.isBlocked(gx,gy))return;
    this.moveQueue=this.findPathTo(gx,gy,false);
  }

  queueStep(dx,dy) {
    if(this.moving)return;
    const x=Math.round((this.hero.x-16)/TILE)+dx;
    const y=Math.round((this.hero.y-16)/TILE)+dy;
    if(!this.isBlocked(x,y))this.moveQueue=[{x,y}];
  }

  moveToNextTile() {
    if(this.moving||!this.moveQueue.length)return;
    const next=this.moveQueue.shift();
    if(this.isBlocked(next.x,next.y)){this.moveQueue=[];return;}
    const occupied=this.foes.some(m=>m.active&&m.gridX===next.x&&m.gridY===next.y);
    if(occupied){this.moveQueue=[];return;}
    this.moving=true;
    const hx=Math.round((this.hero.x-16)/TILE),hy=Math.round((this.hero.y-16)/TILE);
    this.setHeroPose(next.x-hx,next.y-hy,true);
    this.tweens.add({targets:this.hero,x:next.x*TILE+16,y:next.y*TILE+16,duration:145,ease:'Linear',onComplete:()=>{
      this.moving=false;this.setHeroPose(next.x-hx,next.y-hy,false);this.hero.setDepth(this.hero.y+20);
      const stair=(mapData.maps[this.mapId].stairs||[]).find(s=>s.x===next.x&&s.y===next.y);
      if(stair)this.changeMap(stair.to,{x:stair.toX,y:stair.toY});
      this.saveGame();
    }});
  }

  changeMap(id,spawn) {
    this.buildMap(id,spawn);
    this.message='Local: '+mapData.maps[id].name;
    this.cameras.main.startFollow(this.hero,true,.18,.18);
    this.refreshHud();
    this.saveGame();
  }

  talkToNpc(npc) {
    if(!this.questAccepted){this.questAccepted=true;this.message='Missão aceita: derrote 3 Ratos Sombrios.';}
    else if(!this.questDone&&(this.kills.rat||0)>=3){this.questDone=true;this.gainXp(40);this.addItem('health_potion',2);this.message='Missão concluída! Recompensa recebida.';}
    else this.message=this.questDone?'A Curandeira agradece sua ajuda.':'Ratos derrotados: '+(this.kills.rat||0)+'/3.';
    this.panel='Missão';this.refreshHud();this.saveGame();
  }

  gainXp(amount) {
    this.player.xp+=Math.floor(amount*progression.rates.experience);
    while(this.player.xp>=progression.level.baseExperience+((this.player.level-1)*progression.level.experiencePerLevel)){
      this.player.xp-=progression.level.baseExperience+((this.player.level-1)*progression.level.experiencePerLevel);
      this.player.level++;this.player.maxHp+=progression.level.healthPerLevel;this.player.maxMana+=progression.level.manaPerLevel;
      this.player.hp=this.player.maxHp;this.player.mana=this.player.maxMana;
      this.message='Subiu para o nível '+this.player.level+'!';
    }
  }

  train(skill) {
    if(!progression.training.enabled||!progression.training.skills[skill]?.enabled)return;
    this.skillTries[skill]=(this.skillTries[skill]||0)+1;
    const needed=Math.max(1,Math.floor(progression.training.triesPerSkillLevel/progression.rates.skillTraining));
    while(this.skillTries[skill]>=needed){this.skillTries[skill]-=needed;this.skills[skill]=(this.skills[skill]||0)+1;this.message='Skill '+progression.training.skills[skill].label+' aumentou para '+this.skills[skill]+'!';}
  }

  findPathTo(tx,ty,stopAdjacent=false) {
    const sx=Math.round((this.hero.x-16)/TILE),sy=Math.round((this.hero.y-16)/TILE);
    if(this.isBlocked(tx,ty)&&!stopAdjacent)return [];
    const queue=[{x:sx,y:sy,path:[]}],seen=new Set([sx+','+sy]);
    const dirs=[[0,-1],[1,0],[0,1],[-1,0],[1,-1],[1,1],[-1,1],[-1,-1]];
    while(queue.length){
      const node=queue.shift();
      const reached=stopAdjacent?Math.max(Math.abs(node.x-tx),Math.abs(node.y-ty))<=1:node.x===tx&&node.y===ty;
      if(reached)return node.path;
      for(const [dx,dy] of dirs){
        const x=node.x+dx,y=node.y+dy,key=x+','+y;
        if(seen.has(key)||this.isBlocked(x,y))continue;
        if(this.foes.some(m=>m.active&&m.gridX===x&&m.gridY===y))continue;
        if(dx&&dy&&(this.isBlocked(node.x+dx,node.y)||this.isBlocked(node.x,node.y+dy)))continue;
        seen.add(key);queue.push({x,y,path:node.path.concat({x,y})});
      }
    }
    return [];
  }

  nextStepToward(tx,ty) {
    return this.findPathTo(tx,ty,true)[0]||null;
  }

  attack() {
    const m=this.target;
    if(!m?.active){this.message='Toque em um monstro para selecioná-lo.';this.refreshHud();return;}
    const dx=m.gridX-Math.round((this.hero.x-16)/TILE),dy=m.gridY-Math.round((this.hero.y-16)/TILE);
    if(Math.abs(dx)>1||Math.abs(dy)>1){const step=this.nextStepToward(m.gridX,m.gridY);if(step)this.moveQueue=[step];this.message='Perseguindo '+m.data.name+'...';this.refreshHud();return;}
    if(this.time.now-this.lastAttack<progression.combat.attackCooldownMs)return;
    this.lastAttack=this.time.now;
    const damage=progression.combat.playerDamage+Math.floor((this.skills.club-10)/3);
    m.data.hp-=damage;
    if(m.data.hp>0)this.train('club');
    else {this.kills[m.data.id]=(this.kills[m.data.id]||0)+1;this.gainXp(m.data.xp);this.train('club');this.dropLoot(m.data);m.destroy();this.target=null;this.moveQueue=[];this.message='Criatura derrotada. XP +'+m.data.xp;}
    this.refreshHud();this.saveGame();
  }

  castSpell() {
    const m=this.target;
    if(this.player.mana<progression.combat.spellManaCost){this.message='Mana insuficiente.';this.refreshHud();return;}
    if(!m?.active){this.message='Selecione um alvo.';this.refreshHud();return;}
    this.player.mana-=progression.combat.spellManaCost;
    m.data.hp-=progression.combat.spellDamage;this.train('magic');
    if(m.data.hp<=0){this.kills[m.data.id]=(this.kills[m.data.id]||0)+1;this.gainXp(m.data.xp);this.dropLoot(m.data);m.destroy();this.target=null;this.moveQueue=[];}
    this.message='Magia lançada.';this.refreshHud();this.saveGame();
  }

  dropLoot(monster) {
    monster.loot.forEach(entry=>{if(Math.random()<entry.chance*progression.rates.loot)this.addItem(entry.itemId,1);});
  }
  addItem(id,count) {const found=this.bag.find(i=>i.id===id);if(found)found.count+=count;else this.bag.push({id,count});}
  usePotion(id) {
    const item=this.bag.find(i=>i.id===id&&i.count>0);if(!item)return;
    if(id==='health_potion'){if(this.player.hp>=this.player.maxHp)return;this.player.hp=Math.min(this.player.maxHp,this.player.hp+35);}
    if(id==='mana_potion'){if(this.player.mana>=this.player.maxMana)return;this.player.mana=Math.min(this.player.maxMana,this.player.mana+25);}
    item.count--;this.refreshHud();this.saveGame();
  }

  createHud() {
    this.hud=this.add.container(0,0).setScrollFactor(0).setDepth(5000);
    this.hudBg=this.add.graphics();this.hud.add(this.hudBg);
    this.statsText=this.add.text(10,7,'',{fontSize:'12px',color:'#f4e8d1',fontStyle:'bold'});this.hud.add(this.statsText);
    this.targetText=this.add.text(10,32,'',{fontSize:'11px',color:'#e4c88f'});this.hud.add(this.targetText);
    this.panelText=this.add.text(10,57,'',{fontSize:'11px',color:'#fff',backgroundColor:'#172018ee',padding:8,wordWrap:{width:280}});this.hud.add(this.panelText);
    this.buttons=[];
    const defs=[['ATQ',()=>this.attack()],['MAG',()=>this.castSpell()],['VIDA',()=>this.usePotion('health_potion')],['MANA',()=>this.usePotion('mana_potion')],['BOLSA',()=>this.togglePanel('Inventário')],['BATALHA',()=>this.togglePanel('Batalha')],['SKILLS',()=>this.togglePanel('Skills')],['EQUIP',()=>this.togglePanel('Equipamentos')],['QUEST',()=>this.togglePanel('Missão')]];
    defs.forEach(([label,fn])=>{const b=this.add.text(0,0,label,{fontSize:'10px',color:'#fff',backgroundColor:'#485b42',padding:{x:7,y:9}}).setOrigin(.5).setScrollFactor(0).setDepth(5001).setInteractive();b.on('pointerdown',fn);this.buttons.push(b);});
    this.joy=this.add.circle(0,0,35,0x111a20,.7).setStrokeStyle(2,0xb7aa91).setScrollFactor(0).setDepth(5001).setInteractive();
    this.joyDot=this.add.circle(0,0,12,0xd9c7a5).setScrollFactor(0).setDepth(5002);
    this.joy.on('pointerdown',p=>{this.joyPointer=p.id;this.updateJoystick(p);});
    this.input.on('pointermove',p=>{if(this.joyPointer===p.id)this.updateJoystick(p);});
    this.input.on('pointerup',p=>{if(this.joyPointer===p.id){this.joyPointer=null;this.joyVector={x:0,y:0};this.joyDot.setPosition(this.joy.x,this.joy.y);}});
  }

  updateJoystick(p) {
    const dx=p.x-this.joy.x,dy=p.y-this.joy.y,len=Math.max(1,Math.hypot(dx,dy)),scale=Math.min(1,35/len);
    this.joyDot.setPosition(this.joy.x+dx*scale,this.joy.y+dy*scale);
    if(len>12)this.joyVector={x:Math.abs(dx)>Math.abs(dy)?Math.sign(dx):0,y:Math.abs(dy)>=Math.abs(dx)?Math.sign(dy):0};
  }

  togglePanel(name){this.panel=this.panel===name?'':name;this.refreshHud();}
  layoutHud() {
    const w=this.scale.width,h=this.scale.height;
    this.hudBg.clear().fillStyle(0x111820,.96).fillRect(0,0,w,52).fillRect(0,h-88,w,88);
    this.buttons.forEach((b,i)=>b.setPosition(w*(.22+i*.085),h-43));
    this.joy.setPosition(54,h-44);this.joyDot.setPosition(54,h-44);
  }

  refreshHud() {
    if(!this.statsText)return;
    this.statsText.setText('LV '+this.player.level+'  HP '+this.player.hp+'/'+this.player.maxHp+'  MP '+this.player.mana+'/'+this.player.maxMana+'  XP '+this.player.xp);
    this.targetText.setText((this.target?.active?'Alvo: '+this.target.data.name+'  HP '+Math.max(0,this.target.data.hp)+'/'+this.target.data.maxHp:'Lendas RPG  •  '+mapData.maps[this.mapId].name)+(this.message?'  |  '+this.message:''));
    let text='';
    if(this.panel==='Inventário')text='MOCHILA\n'+this.bag.map(i=>(items.find(a=>a.id===i.id)?.name||i.id)+' x'+i.count).join('\n');
    if(this.panel==='Batalha')text='BATALHA\n'+this.foes.filter(m=>m.active).map(m=>m.data.name+' ('+Math.max(0,m.data.hp)+' HP)').join('\n');
    if(this.panel==='Equipamentos')text='EQUIPAMENTOS\nMão: Espada enferrujada\nCabeça: Capuz do Médico\nArmadura: Manto simples\nPernas: Calças de viajante\nPés: Botas gastas';
    if(this.panel==='Skills')text='HABILIDADES\n'+Object.keys(this.skills).map(k=>k.toUpperCase()+': '+this.skills[k]+'  ('+(this.skillTries[k]||0)+' tentativas)').join('\n')+'\nTreine atacando, defendendo e usando magia.';
    if(this.panel==='Missão')text=this.questDone?'MISSÃO CONCLUÍDA\nA Curandeira agradece.':this.questAccepted?'PRIMEIRA CAÇADA\nRatos Sombrios: '+(this.kills.rat||0)+'/3':'Fale com a Curandeira para aceitar.';
    this.panelText.setText(text);this.panelText.setVisible(!!text);
  }

  saveGame() {
    const gridX=Math.round((this.hero?.x-16)/TILE),gridY=Math.round((this.hero?.y-16)/TILE);
    this.savedGrid={x:gridX,y:gridY};this.savedMapId=this.mapId;
    try{localStorage.setItem(SAVE_KEY,JSON.stringify({player:this.player,skills:this.skills,skillTries:this.skillTries,bag:this.bag,kills:this.kills,questAccepted:this.questAccepted,questDone:this.questDone,mapId:this.mapId,gridX,gridY}));}catch(e){}
  }
  loadGame() {
    try{const s=JSON.parse(localStorage.getItem(SAVE_KEY));if(!s)return;Object.assign(this.player,s.player||{});Object.assign(this.skills,s.skills||{});Object.assign(this.skillTries,s.skillTries||{});this.bag=s.bag||this.bag;this.kills=s.kills||{};this.questAccepted=!!s.questAccepted;this.questDone=!!s.questDone;this.mapId=mapData.maps[s.mapId]?s.mapId:this.mapId;this.savedGrid={x:s.gridX,y:s.gridY};this.savedMapId=s.mapId;}catch(e){}
  }

  findMonsterStep(monster,px,py) {
    const queue=[{x:monster.gridX,y:monster.gridY,first:null}],seen=new Set([monster.gridX+','+monster.gridY]),dirs=[[0,-1],[1,0],[0,1],[-1,0],[1,-1],[1,1],[-1,1],[-1,-1]];
    while(queue.length){
      const node=queue.shift();
      if(Math.max(Math.abs(node.x-px),Math.abs(node.y-py))<=1)return node.first;
      for(const [dx,dy] of dirs){
        const x=node.x+dx,y=node.y+dy,key=x+','+y;
        if(seen.has(key)||this.isBlocked(x,y)||(x===px&&y===py))continue;
        if(this.foes.some(other=>other!==monster&&other.active&&other.gridX===x&&other.gridY===y))continue;
        if(dx&&dy&&(this.isBlocked(node.x+dx,node.y)||this.isBlocked(node.x,node.y+dy)))continue;
        seen.add(key);queue.push({x,y,first:node.first||{x,y}});
      }
    }
    return null;
  }

  updateMonsterCombat() {
    const px=Math.round((this.hero.x-16)/TILE), py=Math.round((this.hero.y-16)/TILE);
    this.foes.forEach(m=>{
      if(!m.active)return;
      const distance=Math.max(Math.abs(m.gridX-px),Math.abs(m.gridY-py));
      if(distance>1 && distance<=6 && this.time.now-(m.data.lastMove||0)>=850 && !this.moving){
        const next=this.findMonsterStep(m,px,py);
        if(next){
          const sx=next.x-m.gridX,sy=next.y-m.gridY;
          m.data.lastMove=this.time.now;m.gridX=next.x;m.gridY=next.y;
          const dir=Math.abs(sx)>Math.abs(sy)?(sx<0?'left':'right'):(sy<0?'up':'down');
          m.bodySprite?.anims.play((m.data.id==='slime'?'zombie-':'skeleton-')+dir,true);
          this.tweens.add({targets:m,x:next.x*TILE+16,y:next.y*TILE+16,duration:220,ease:'Linear'});
        }
      }
      if(distance<=1 && this.time.now-(m.data.lastAttack||0)>=progression.combat.monsterAttackCooldownMs){
        m.data.lastAttack=this.time.now;
        this.player.hp=Math.max(0,this.player.hp-m.data.attack);
        this.train('shielding');
        if(this.player.hp<=0){
          this.player.hp=this.player.maxHp; this.player.mana=this.player.maxMana;
          this.changeMap('twilight_village',mapData.maps.twilight_village.spawn);
          this.message='Você foi derrotado e voltou à vila.';
        }
        this.refreshHud();
      }
    });
  }

  update() {
    const left=this.cursors.left.isDown||this.keys.A.isDown||this.joyVector.x<0;
    const right=this.cursors.right.isDown||this.keys.D.isDown||this.joyVector.x>0;
    const up=this.cursors.up.isDown||this.keys.W.isDown||this.joyVector.y<0;
    const down=this.cursors.down.isDown||this.keys.S.isDown||this.joyVector.y>0;
    let dx=0,dy=0;if(left)dx=-1;else if(right)dx=1;else if(up)dy=-1;else if(down)dy=1;
    if(!this.moving && (dx||dy)){this.queueStep(dx,dy);this.joyVector={x:0,y:0};}
    if(!this.moving && this.moveQueue.length)this.moveToNextTile();
    this.updateMonsterCombat();
    if(this.target?.active && !this.moving){
      const px=Math.round((this.hero.x-16)/TILE),py=Math.round((this.hero.y-16)/TILE);
      const d=Math.max(Math.abs(this.target.gridX-px),Math.abs(this.target.gridY-py));
      if(d>1 && this.time.now-this.lastPursuit>260){this.lastPursuit=this.time.now;const step=this.nextStepToward(this.target.gridX,this.target.gridY);if(step)this.moveQueue=[step];}
      else if(d<=1 && this.time.now-this.lastAttack>=progression.combat.attackCooldownMs)this.attack();
    }
    if(Phaser.Input.Keyboard.JustDown(this.keys.SPACE))this.attack();
    if(Phaser.Input.Keyboard.JustDown(this.keys.I))this.togglePanel('Inventário');
    if(Phaser.Input.Keyboard.JustDown(this.keys.B))this.togglePanel('Batalha');
    if(Phaser.Input.Keyboard.JustDown(this.keys.Q))this.togglePanel('Skills');
    if(Phaser.Input.Keyboard.JustDown(this.keys.ONE))this.usePotion('health_potion');
    if(Phaser.Input.Keyboard.JustDown(this.keys.TWO))this.castSpell();
    if(this.time.now-this.lastSave>10000){this.lastSave=this.time.now;this.saveGame();}
  }
}