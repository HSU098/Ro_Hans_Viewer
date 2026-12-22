'use strict';
// The image IDs come from world.json. Tests compare both lists before release.
const version='0.28.42';
const cardIds=`
4001 4002 4003 4004 4006 4007 4008 4009 4010 4012 4013 4014 4015 4016 4017 4019 4020 4021
4022 4023 4024 4025 4026 4027 4028 4029 4030 4033 4034 4035 4037 4038 4040 4043 4044 4047
4048 4049 4052 4053 4054 4055 4060 4061 4062 4064 4065 4066 4068 4069 4071 4072 4073 4074
4077 4081 4082 4084 4085 4086 4087 4088 4089 4090 4091 4093 4094 4095 4097 4098 4099 4100
4101 4102 4103 4104 4106 4107 4109 4110 4111 4112 4113 4114 4115 4116 4117 4119 4121 4122
4123 4124 4125 4126 4127 4128 4129 4131 4133 4134 4136 4137 4138 4139 4140 4141 4142 4143
4144 4145 4146 4147 4148 4155 4157 4159 4160 4166 4168 4169 4170 4171 4172 4174 4175 4176
4178 4179 4181 4182 4183 4184 4185 4187 4188 4190 4191 4193 4195 4197 4198 4199 4202 4203
4204 4205 4206 4207 4208 4209 4210 4211 4212 4214 4216 4217 4218 4221 4222 4225 4227 4229
4230 4235 4236 4237 4238 4239 4240 4242 4243 4244 4248 4250 4253 4254 4255 4256 4258 4259
4262 4263 4265 4266 4267 4269 4275 4276 4278 4279 4282 4283 4286 4287 4290 4291 4293 4294
4296 4297 4299 4300 4301 4302 4303 4306 4313 4314 4316 4318 4319 4320 4321 4322 4323 4324
4327 4328 4330 4340 4342 4346 4347 4348 4349 4350 4351 4352 4353 4354 4357 4358 4359 4360
4361 4362 4363 4364 4365 4366 4367 4368 4369 4370 4371 4372 4374 4375 4376 4378 4379 4380
4381 4382 4383 4384 4385 4386 4387 4389 4391 4392 4393 4394 4395 4396 4397 4398 4399 4400
4401 4402 4403 4407 4409 4410 4411 4412 4413 4414 4415 4416 4417 4418 4419 4426 4429 4430
4431 4432 4433 4434 4438 4440 4441 4456 4462 4463 4485 4487 4488 4490 4524 4525 4533 4534
4601 4603 4640 4641 4642 4643 4644 4645 4646 4647 4648 4649 4650 4651 4652 4653 4654 4655
4656 4657 4658 4659 4660 4661 4662 4663 4664 4665 4666 4667 4668 4669 4670 4671 4672 4673
4674 4675 4676 4677 4678 4679 4680 4681 4682 4683 4684 4685 4686 4687 4688 4689 4690 4691
4692 4968 4969 4970 4971 4972 4973 4974 4975 4976 4977 4978 4979 4980 4981 4982 4983 4984
4985 4986 4987 4988 4989 4990 4991 4992 4993 4994 4995 4996 4997 4998
`.trim().split(/\s+/);
const spriteIds=`
poring lunatic fabre pupa drops picky roda_frog peco_egg
condor savage_babe creamy hornet mandragora baby_desert_wolf rocker eclipse
toad dragon_fly vocal mastering thief_bug_egg familiar thief_bug tarou
plankton drainliar thief_bug_female cramp tarou_bite tarou_plague tarou_burrow golden_thief_bug
chonchon goblin kobold orc_skeleton ghostring orc_hero osiris baphomet
orc_baby goblin_archer orc_archer orc_zombie goblin_leader kobold_leader verit mummy
matyr isis minorous ancient_mummy hunter_fly side_winder argiope baphomet_jr
killer_mantis leib_olmai sasquatch leaf_cat dumpling_child stone_shooter iron_fist kapha
spring_rabbit enchanted_peach_tree wooden_golem zhu_po_long the_paper wanderer green_maiden white_lady
evil_snake_lord christmas_goblin cookie christmas_cookie cruiser myst_case siroma teddy_bear
snowier gazeti ice_titan baby_hatii freezer hatii stormy_knight antonio
ghoul jakk marionette deviruchi nightmare giant_whisper ogretooth doppelganger
dracula alarm rideword clock punk bathory joker dark_frame
mimic clock_tower_manager owl_duke executioner mysteltainn owl_baron novus novus_novus
ferus_ferus acidus_acidus ancient_mimic dragon_egg ferus acidus hydrolancer detardeurus
ktullanux evil_druid wraith raydric raydric_archer khalitzburg zombie_prisoner skeleton_prisoner
chimera abysmal_knight bloody_knight dark_illusion dark_lord lude quve heirozoist
gibbet disguise bloody_murderer loli_ruri dullahan lord_of_the_dead fallen_bishop_hibram miyabi_doll
firelock_soldier poison_toad jing_guai bloody_butterfly shinobi evil_nymph mao_guai karakasa
tengu taoist_hermit tao_gunka mao_guai_lord evil_nymph_queen samurai_specter sealed_cat_o_nine_tails false_angel
violy mini_demon incubus succubus diabolic deleter nightmare_terror banshee
medusa alice dark_priest medusa_queen necromancer incubus_duke succubus_duchess valkyrie_randgris
sealed_gloom_under_night magmaring knocker kaho explosion fire_imp golem lava_golem
bomb_poring byorgue kasa salamander lava_golem_king golem_king ifrit sealed_ifrit
vanberk isilla hodremlin agav echio baroness_of_retribution mistress_of_shelter seeker
lady_solace maero_of_thanatos dolor_of_thanatos odium_of_thanatos despero_of_thanatos memory_of_thanatos sealed_dark_lord venatu
dimik archdam plasma remover dame_of_sentinel gemini_s58 monemus apocalipse
vesper alicel aliot aliza constant photon_cannon rsx_0806 alicel_prototype
aliot_guardian aliza_head_maid kiel_d01 egnigem_cenia wickebine_tres armeyer_dinze errende_ebecee kavach_icarus
laurell_weinder seyren_windsor eremes_guile whitesmith_howard lord_knight_seyren assassin_cross_eremes howard_alt_eisen margaretha_sorin
cecil_damon kathryne_keyron mutated_egnigem mutated_kavach mutated_errende high_priest_margaretha high_wizard_kathryne sniper_cecil
desert_wolf frilldora sandman scorpion anacondaq hode desert_wolf_alpha frilldora_king
sandman_colossus phreeoni andre deniro vitata ant_egg giearth maya_purple
soldier_ant_captain ant_egg_nest maya pasana marduk requiem zerom c5_minorous
c5_isis anubis c5_ancient_mummy c5_mimic pharaoh amon_ra arclouze c5_mummy
c5_verit c5_matyr mutant_dragonoid morocc_incarnation_1 morocc_incarnation_2 morocc_incarnation_3 wounded_morocc morocc_incarnation_true
satan_morocc tatacho hillslion centipede centipede_larva seal tendrilion cornus
naga hardrock_mammoth gopinich_frost tamruan kraben sea_otter wild_rose grove
new_year_doll rice_cake mime_monkey lady_tanee leak kukre marina hydra
whisper penomena sword_fish pirate_skel drake vadon cornutus marse
phen obeaune marine_sphere merman kraken_leg deviace strouf king_dramoh
kraken spore willow poporing snake worm_tail poison_spore smokie
wolf elder_willow dragon_tail bigfoot greatest_general dokebi nine_tail angeling
deviling vagabond_wolf eddga zombie skeleton skel_archer skel_soldier munak
bon_gun sohee horong skeleton_general cat_o_nine_tail hyegun moonlight orc_warrior
orc_lady high_orc orc_lord raid_flower md_giant_octopus md_octopus md_octopus_leg raid_tentacle
celine_kimi raid_toy_captain raid_giftbox nidhoggrs_shadow nydhog_memory1_1 nydhog_memory1_2 raid_memory_crystal faceworm_queen
faceworm_larva faceworm faceworm_dark mg_amdarais mg_corruption_root raid_candle grim_reaper_ankou mutant_verit
raid_soul_lamp beelzebub raid_apostle raid_fly_nest
`.trim().split(/\s+/);
const allowed=new Set([
  ...cardIds.map(id=>'cards/'+id+'.png'),
  ...spriteIds.map(id=>'sprites/'+id+'.png')
]);
const root=new URL('./_art/'+version+'/',self.registration.scope).href;
const prefix='hans-pictures:'+self.registration.scope+':';
const cacheName=prefix+version;
const remote='https://ro.hans-webgametw.com/assets/';
const limit=48;
const pending=new Map();
let writes=Promise.resolve();

// Serialize writes so simultaneous downloads never grow the cache beyond the limit.
// Failures to open or write storage must not prevent the browser from showing images.
function mutate(action){
  writes=writes.then(action).catch(()=>{});
  return writes;
}
async function load(path){
  const key=root+path;
  let cache;
  try{
    await writes;
    cache=await caches.open(cacheName);
    const hit=await cache.match(key);
    if(hit)return {image:hit};
  }catch{cache=null}
  // Browsers reject no-cors requests with a redirect mode other than follow.
  const image=await fetch(remote+path,{
    method:'GET',mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'follow'
  });
  if(image.type!=='opaque'&&!image.ok)throw Error('Image unavailable');
  if(!cache)return {image};
  const copy=image.clone();
  const saved=mutate(async()=>{
    const keys=await cache.keys();
    for(const stale of keys.slice(0,Math.max(0,keys.length-limit+1)))await cache.delete(stale);
    await cache.put(key,copy);
  });
  return {image,saved};
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>{
  event.waitUntil(Promise.all([
    self.clients.claim(),
    mutate(async()=>{
      for(const key of await caches.keys()){
        if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
      }
    })
  ]));
});
self.addEventListener('fetch',event=>{
  const r=event.request;
  if(r.method!=='GET'||r.mode!=='no-cors'||r.destination!=='image'||!r.url.startsWith(root))return;
  const path=r.url.slice(root.length);
  if(!allowed.has(path))return;
  if(!pending.has(path)){
    const result=load(path);
    const done=result.then(r=>r.saved,()=>{}).finally(()=>pending.delete(path));
    pending.set(path,{result,done});
  }
  const {result,done}=pending.get(path);
  event.respondWith(result.then(r=>r.image.clone()).catch(()=>Response.error()));
  event.waitUntil(done);
});
// A cross-origin opaque response cannot be decoded here. Drop it if <img> reports an error.
self.addEventListener('message',event=>{
  const {type,path}=event.data||{};
  if(type!=='forget-image'||!allowed.has(path))return;
  event.waitUntil(mutate(async()=>{
    const cache=await caches.open(cacheName);
    await cache.delete(root+path);
  }));
});
