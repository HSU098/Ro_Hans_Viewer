'use strict';
// Image paths come from world.json, skill-icons.json and equipment.json.
const version='0.29.0';
const cardIds=`
4001 4002 4003 4004 4006 4007 4008 4009 4010 4012 4013 4014 4015 4016 4017 4019
4020 4021 4022 4023 4024 4025 4026 4027 4028 4029 4030 4033 4034 4035 4037 4038
4040 4043 4044 4047 4048 4049 4052 4053 4054 4055 4060 4061 4062 4064 4065 4066
4068 4069 4071 4072 4073 4074 4077 4081 4082 4084 4085 4086 4087 4088 4089 4090
4091 4093 4094 4095 4097 4098 4099 4100 4101 4102 4103 4104 4106 4107 4109 4110
4111 4112 4113 4114 4115 4116 4117 4119 4121 4122 4123 4124 4125 4126 4127 4128
4129 4131 4133 4134 4136 4137 4138 4139 4140 4141 4142 4143 4144 4145 4146 4147
4148 4155 4157 4159 4160 4166 4168 4169 4170 4171 4172 4174 4175 4176 4178 4179
4181 4182 4183 4184 4185 4187 4188 4190 4191 4193 4195 4197 4198 4199 4202 4203
4204 4205 4206 4207 4208 4209 4210 4211 4212 4214 4216 4217 4218 4220 4221 4222
4225 4227 4229 4230 4235 4236 4237 4238 4239 4240 4242 4243 4244 4246 4248 4250
4253 4254 4255 4256 4258 4259 4262 4263 4265 4266 4267 4269 4275 4276 4278 4279
4282 4283 4286 4287 4290 4291 4293 4294 4296 4297 4299 4300 4301 4302 4303 4305
4306 4311 4313 4314 4316 4318 4319 4320 4321 4322 4323 4324 4327 4328 4330 4331
4340 4342 4346 4347 4348 4349 4350 4351 4352 4353 4354 4357 4358 4359 4360 4361
4362 4363 4364 4365 4366 4367 4368 4369 4370 4371 4372 4374 4375 4376 4378 4379
4380 4381 4382 4383 4384 4385 4386 4387 4389 4391 4392 4393 4394 4395 4396 4397
4398 4399 4400 4401 4402 4403 4407 4409 4410 4411 4412 4413 4414 4415 4416 4417
4418 4419 4426 4429 4430 4431 4432 4433 4434 4438 4440 4441 4456 4457 4458 4462
4463 4468 4470 4472 4476 4485 4487 4488 4490 4508 4509 4510 4516 4524 4525 4526
4529 4533 4534 4582 4583 4584 4585 4586 4587 4588 4589 4590 4591 4592 4596 4601
4603 4606 4607 4626 4627 4629 4631 4638 4640 4641 4642 4643 4644 4645 4646 4647
4648 4649 4650 4651 4652 4653 4654 4655 4656 4657 4658 4659 4660 4661 4662 4663
4664 4665 4666 4667 4668 4669 4670 4671 4672 4673 4674 4675 4676 4677 4678 4679
4680 4681 4682 4683 4684 4685 4686 4687 4688 4689 4690 4691 4692 4693 4694 4695
4696 4697 4698 4699 4700 4701 4702 4703 4704 4705 4706 4707 4708 4968 4969 4970
4971 4972 4973 4974 4975 4976 4977 4978 4979 4980 4981 4982 4983 4984 4985 4986
4987 4988 4989 4990 4991 4992 4993 4994 4995 4996 4997 4998 27025 27030 27103 27123
27125 27209 27224 27225 27298 27304 27306 27308 27310 27328 27329 27358 27360 300001 300009 300019
300145 300148 300195 300199 300211 300214 300215 300216 300217 300222 300244 300249 300251 300266 300271 300272
300273 300279
`.trim().split(/\s+/);
const spriteIds=`
abysmal_knight acidus acidus_acidus agav alarm alice alicel alicel_prototype
aliot aliot_guardian aliza aliza_head_maid alligator amon_ra anacondaq ancient_mimic
ancient_mummy andre angeling anopheles ant_egg ant_egg_nest antonio anubis
apocalipse arc_angeling archdam arclouze argiope argos armeyer_dinze assassin_cross_eremes
assaulter assaulter_captain baby_desert_wolf baby_hatii bakonawa bangungot banshee baphomet
baphomet_jr baroness_of_retribution bathory beelzebub bigfoot bloody_butterfly bloody_knight bloody_murderer
boitata bomb_poring bon_gun bradium_king breeze bungisngis_king buwaya buwaya_fake
byorgue c5_ancient_mummy c5_isis c5_matyr c5_mimic c5_minorous c5_mummy c5_verit
cat_o_nine_tail cecil_damon celine_kimi centipede centipede_larva chimera chonchon christmas_cookie
christmas_goblin clock clock_tower_manager condor constant cookie cornus cornutus
cramp creamy cruiser dame_of_sentinel dark_frame dark_illusion dark_lord dark_priest
dead_king death_word deleter demon_pungus deniro desert_wolf desert_wolf_alpha despero_of_thanatos
detardeurus deviace deviling deviruchi diabolic dimik disguise dokebi
dolor_of_thanatos doppelganger dracula dragon_egg dragon_fly dragon_tail drainliar drake
driller drops dullahan dumpling_child duneyrr echio eclipse eddga
eggyra egnigem_cenia elder elder_willow enchanted_peach_tree engkanto engkanto_elder eremes_guile
errende_ebecee evil_druid evil_nymph evil_nymph_queen evil_snake_lord evil_snake_lord_b1 executioner explosion
fabre faceworm faceworm_dark faceworm_larva faceworm_queen fallen_bishop_hibram false_angel familiar
ferus ferus_ferus fire_imp firelock_soldier flame_skull freezer frilldora frilldora_king
gajomart gargoyle gazeti gemini_s58 ghostring ghoul giant_whisper gibbet
giearth gig goat goblin goblin_archer goblin_leader golden_thief_bug golem
golem_king gopinich_frost greatest_general green_maiden gremlin grim_reaper_ankou grizzly grove
gryphon hardrock_mammoth harpy hatii headless_mule heater heirozoist high_orc
high_priest_margaretha high_wizard_kathryne hillslion hode hodremlin hornet horong howard_alt_eisen
hunter_fly hydra hydrolancer hyegun ice_titan ifrit incubus incubus_duke
iron_fist isilla isis jakk jejeling jing_guai joker kaho
kapha karakasa kasa kathryne_keyron kavach_icarus khalitzburg kiel_d01 killer_mantis
king_dramoh knocker kobold kobold_leader kraben kraken kraken_leg ktullanux
kukre lady_solace lady_tanee laurell_weinder lava_golem lava_golem_king leaf_cat leak
leib_olmai loli_ruri lord_knight_seyren lord_of_the_dead lost_dragon lude lunatic maero_of_thanatos
magmaring manananggal manananggal_queen mandragora mangkukulam mangkukulam_elder mao_guai mao_guai_lord
marduk margaretha_sorin marina marine_sphere marionette marse mastering matyr
maya maya_purple md_giant_octopus md_octopus md_octopus_leg medusa medusa_queen megalith
memory_of_thanatos merman metaller mg_amdarais mg_corruption_root mime_monkey mimic mini_demon
minorous mistress mistress_of_shelter miyabi_doll monemus moonlight morocc_incarnation_1 morocc_incarnation_2
morocc_incarnation_3 morocc_incarnation_true mummy munak mutant_dragonoid mutant_verit mutated_egnigem mutated_errende
mutated_kavach myst myst_case mysteltainn naga naght_sieger necromancer new_year_doll
nidhoggrs_shadow nightmare nightmare_terror nine_tail novus novus_novus noxious nydhog_memory1_1
nydhog_memory1_2 obeaune obsidian odium_of_thanatos ogretooth orc_archer orc_baby orc_hero
orc_lady orc_lord orc_skeleton orc_warrior orc_zombie osiris owl_baron owl_duke
pasana peco_egg penomena permeter pharaoh phen photon_cannon phreeoni
picky pirate_skel pitman plankton plasma poison_spore poison_toad poporing
porcellio poring punk pupa quve ragged_zombie raid_apostle raid_candle
raid_flower raid_fly_nest raid_giftbox raid_memory_crystal raid_soul_lamp raid_tentacle raid_toy_captain raydric
raydric_archer remover requiem rice_cake rideword rocker roda_frog rsx_0806
salamander samurai_specter sandman sandman_colossus sasquatch satan_morocc savage_babe scorpion
sea_otter seal sealed_cat_o_nine_tails sealed_dark_lord sealed_gloom_under_night sealed_ifrit seeker seyren_windsor
shinobi side_winder siroma skeggiold skel_archer skel_soldier skeleton skeleton_general
skeleton_prisoner skeleton_worker skogul sleeper smokie snake sniper_cecil snowier
sohee soldier_ant_captain solider spore spring_rabbit stalactic_golem stone_shooter stormy_knight
strouf succubus succubus_duchess sword_fish tamruan tao_gunka taoist_hermit tarou
tarou_bite tarou_burrow tarou_plague tatacho teddy_bear tendrilion tengu the_paper
thief_bug thief_bug_egg thief_bug_female tikbalang tikbalang_king tiyanak toad torturous_redeemer
turtle_general ungoliant vadon vagabond_wolf valkyrie_b1 valkyrie_randgris vanberk venatu
venomous verit vesper violy vitata vocal wakwak wakwak_giant
wakwak_giant_e wanderer whisper white_lady whitesmith_howard wickebine_tres wild_rose willow
wind_ghost wish_maiden wolf wooden_golem wootan_fighter worm_tail wounded_morocc wraith
wraith_dead zealotus zerom zhu_po_long zombie zombie_master zombie_prisoner zombie_slaughter
`.trim().split(/\s+/);
const iconIds=`
ab_adoramus ab_ancilla ab_canto ab_cheal ab_clementia ab_convenio ab_duplelight ab_epiclesis
ab_eucharistica ab_expiatio ab_highnessheal ab_judex ab_laudaagnus ab_laudaramus ab_offertorium ab_oratio
ab_praefatio ab_renovatio ab_secrament ab_silentium ab_vituperatum abc_abyss_dagger abc_abyss_flame abc_abyss_slayer
abc_abyss_square abc_abyss_strike abc_chasing_break abc_chasing_shot abc_dagger_and_bow_m abc_deft_stab abc_frenzy_shot abc_from_the_abyss
abc_hit_and_sliding abc_strip_shadow abc_unlucky_rush ac_arcaneshot ac_arrowrain ac_chargearrow ac_concentration ac_double
ac_firearrow ac_makingarrow ac_owl ac_retreat ac_shower ac_vulture acc_ore_1 acc_ore_2
acc_ore_3 acc_ore_4 acc_stone_1 acc_stone_2 acc_stone_3 acc_stone_4 ag_all_bloom ag_astral_strike
ag_climax ag_crimson_arrow ag_crystal_impact ag_deadly_projection ag_destructive_hurricane ag_energy_conversion ag_floral_flare_road ag_frozen_slash
ag_mystery_illusion ag_rain_of_crystal ag_rock_down ag_soul_vc_strike ag_storm_cannon ag_strantum_tremor ag_tornado_storm ag_twohandstaff
ag_violent_quake al_angelus al_blessing al_crucis al_cure al_decagi al_demonbane al_dp
al_heal al_holylight al_holywater al_incagi al_pneuma al_ruwach am_acidterror am_axemastery
am_berserkpitcher am_bioethics am_biotechnology am_callhomun am_cannibalize am_cp_armor am_cp_helm am_cp_shield
am_cp_weapon am_createcreature am_cultivation am_demonstration am_drillmaster am_flamecontrol am_healhomun am_learningpotion
am_pharmacy am_potionpitcher am_rest am_resurrecthomun am_twilight1 am_twilight2 as_cloaking as_enchantpoison
as_grimtooth as_katar as_left as_poisonreact as_poisonzone as_refpoison as_right as_sonicaccel
as_sonicblow as_splasher as_venomdust as_venomknife asc_breaker asc_cdp asc_edp asc_enchantpoison
asc_hallucination asc_katar asc_meteorassault at_aero_crash at_aero_sync at_alpha_claw at_alpha_phase at_apex_phase
at_chilling_blast at_feral_claw at_flip_flap at_frenzy_fang at_furios_storm at_glacier_monolith at_glacier_nova at_glacier_shard
at_glacier_stomp at_gravity_hole at_nature_aid at_nature_harmony at_pinion_shot at_primal_claw at_pulse_of_madness at_quill_spear
at_roaring_charge at_roaring_piercer at_savage_lunge at_six_sense at_sixth_sense at_solid_stomp at_tempest_flap at_terra_harvest
at_terra_wave axe_furious ba_appleidun ba_assassincross ba_dissonance ba_frostjoke ba_frostjoker ba_musicallesson
ba_musicalstrike ba_pangvoice ba_poembragi ba_poembragi2 ba_whistle bd_adaptation bd_drumbattlefield bd_encore
bd_eternalchaos bd_intoabyss bd_lullaby bd_ragnarok bd_richmankim bd_ringnibelungen bd_rokisweil bd_siegfried
bo_acidified_zone_fire bo_acidified_zone_ground bo_acidified_zone_water bo_acidified_zone_wind bo_advance_protection bo_bionic_pharmacy bo_bionics_m bo_creeper
bo_dust_explosion bo_explosive_powder bo_helltree bo_mayhemic_thorns bo_mystery_powder bo_researchreport bo_the_whole_protection bo_wooden_fairy
bo_woodenwarrior bs_adrenaline bs_adrenaline2 bs_axe bs_dagger bs_enchantedstone bs_findingore bs_greed
bs_hammerfall bs_hiltbinding bs_iron bs_knuckle bs_mace bs_making_scrolls bs_maximize bs_orideocon
bs_overthrust bs_repairweapon bs_skintemper bs_spear bs_steel bs_sword bs_twohandsword bs_unfairlytrick
bs_weaponperfect bs_weaponresearch cd_arbitrium cd_argutus_telum cd_argutus_vita cd_benedictum cd_competentia cd_dilectio_heal
cd_divinus_flos cd_effligo cd_fidus_animus cd_framen cd_mace_book_m cd_mediale_votum cd_petitio cd_pneumaticus_procella
cd_presens_acies cd_religio cd_reparatio cg_arrowvulcan cg_hermode cg_longingfreedom cg_marionette cg_moonlit
cg_specialsinger cg_tarotcard ch_chaincrush ch_palmstrike ch_soulcollect ch_tigerfist con_meteor_extract con_meteorite_dust
con_meteorite_fragment cr_aciddemonstration cr_alchemy cr_autoguard cr_cultivation cr_defender cr_devotion cr_fullprotection
cr_grandcross cr_holycross cr_providence cr_reflectshield cr_shieldboomerang cr_shieldcharge cr_shrink cr_slimpitcher
cr_spearquicken cr_synthesispotion cr_trust dc_dancinglesson dc_dontforgetme dc_fortunekiss dc_fortunekiss2 dc_humming
dc_scream dc_serviceforyou dc_throwarrow dc_uglydance dc_winkcharm dk_chargingpierce dk_dragonic_aura dk_dragonic_breath
dk_dragonic_pierce dk_hackandslasher dk_madness_crusher dk_servant_w_demol dk_servant_w_phantom dk_servantweapon dk_stormslash dk_twohanddef
dk_vigor dr_around_flower dr_beasty_nose dr_blood_howling dr_cruel_bite dr_cutting_wind dr_earth_flower dr_enrage_raptor
dr_enrage_wolf dr_flicking_tonado dr_hunger dr_ice_cloud dr_ice_totem dr_low_flight dr_nature_logic dr_nature_shield
dr_nomercy_claw dr_preening dr_sharpe_eyes dr_shooting_feather dr_truth_of_earth dr_truth_of_ice dr_truth_of_wind dr_wereraptor
dr_wind_bomb em_activity_burn em_conflagration em_diamond_storm em_elemental_buster em_elemental_spirit_m em_elemental_veil em_increasing_activity
em_lightning_land em_magic_book_m em_psychic_stream em_spell_enchanting em_summon_elemental_ardor em_summon_elemental_diluvio em_summon_elemental_serpens em_summon_elemental_terremotus
em_terra_drive em_venom_swamp gc_antidote gc_cloakingexceed gc_counterslash gc_createnewpoison gc_crossimpact gc_crossripperslasher
gc_darkcrow gc_darkillusion gc_hallucinationwalk gc_phantommenace gc_poisoningweapon gc_poisonsmoke gc_researchnewpoison gc_rollingcutter
gc_venomimpress gc_venompressure gc_weaponblocking gc_weaponcrush gd_approval gd_battleorder gd_chargeshout_beating gd_chargeshout_flag
gd_charisma gd_development gd_emergency_move gd_emergencycall gd_extension gd_gloryguild gd_glorywounds gd_guardresearch
gd_guardup gd_guild_storage gd_hawkeyes gd_kafracontract gd_leadership gd_regeneration gd_restore gd_soulcold
gn_blood_sucker gn_cart_tornado gn_cartboost gn_cartcannon gn_changematerial gn_crazyweed gn_demonic_fire gn_fire_expansion
gn_hells_plant gn_illusiondoping gn_makebomb gn_mandragora gn_mix_cooking gn_remodeling_cart gn_s_pharmacy gn_slingitem
gn_spore_explosion gn_thorns_trap gn_training_sword gn_wallofthorn gs_adjustment gs_bullseye gs_chainaction gs_cracker
gs_desperado gs_dust gs_fling gs_fullbuster gs_gatlingfever gs_glittering gs_grounddrift gs_increasing
gs_madnesscancel gs_magicalbullet gs_piercingshot gs_rapidshower gs_singleaction gs_snakeeye gs_spreadattack gs_tracking
gs_tripleaction hn_breakinglimit hn_doublebowlingbash hn_ground_gravitation hn_hells_drive hn_jack_frost_nova hn_jupitel_thunder_storm hn_mega_sonic_blow
hn_meteor_storm_buster hn_napalm_vulcan_strike hn_overcoming_crisis hn_rulebreak hn_selfstudy_socery hn_selfstudy_tatics hn_shield_chain_rush hp_assumptio
hp_basilica hp_manarecharge hp_meditatio hs_bs_axe hs_bs_giant_axe ht_anklesnare ht_beastbane ht_blastmine
ht_blitzbeat ht_blizbeat ht_claymoretrap ht_detecting ht_falcon ht_flasher ht_landmine ht_phantasmic
ht_poisonslow ht_power ht_removetrap ht_sandman ht_shockwave ht_skidtrap ht_springtrap ht_steelcrow
ht_talkiebox hw_gravitation hw_magiccrasher hw_magicpower hw_napalmvulcan hw_souldrain ig_attack_stance ig_grand_judgement
ig_guard_stance ig_guardian_shield ig_holy_shield ig_imperial_cross ig_imperial_pressure ig_judgement_cross ig_overslash ig_radiant_spear
ig_rebound_shield ig_shield_mastery ig_shield_shooting iq_blazing_flame_blast iq_exposion_blaster iq_firm_faith iq_first_brand iq_first_faith_power
iq_judge iq_massive_f_blaster iq_oleum_sanctum iq_powerful_faith iq_second_faith iq_second_flame iq_second_judgement iq_sincere_faith
iq_third_consecration iq_third_exor_flame iq_third_punish iq_will_of_faith itm_tomahawk kg_kagehumi kg_kagemusya kg_kyomu
kn_autocounter kn_bowlingbash kn_brandishspear kn_cavaliermastery kn_chargeatk kn_onehand kn_pierce kn_riding
kn_spearboomerang kn_spearmastery kn_spearstab kn_twohandquicken ko_bakuretsu ko_dohu_koukai ko_genwaku ko_happokunai
ko_huumaranka ko_hyouhu_hubuki ko_izayoi ko_jyumonjikiri ko_jyusatsu ko_kahu_enten ko_kaihou ko_kazehu_seiran
ko_kyougaku ko_left ko_makibishi ko_meikyousisui ko_muchanage ko_right ko_setsudan ko_yamikumo
ko_zanzou ko_zenkai kr_chop_chop kr_claw_wave kr_double_slash kr_earth_bud kr_earth_drill kr_earth_stamp
kr_feather_sprinkle kr_ground_bloom kr_ice_pillar kr_ice_splash kr_iron_howling kr_nasty_slash kr_nature_protection kr_nature_vigour
kr_raptorial_instinct kr_sharpen_gust kr_sharpen_hail kr_thundering_call kr_thundering_focus kr_thundering_orb kr_typhoon_wing kr_wind_veil
kr_wolf_instinct lg_banding lg_banishingpoint lg_cannonspear lg_earthdrive lg_exeedbreak lg_forceofvanguard lg_hesperuslit
lg_inspiration lg_kings_grace lg_moonslasher lg_overbrand lg_piety lg_pinpointattack lg_prestige lg_rageburst
lg_rayofgenesis lg_reflectdamage lg_shieldpress lg_shieldspell lg_trample lk_aurablade lk_berserk lk_concentration
lk_fury lk_headcrush lk_jointbeat lk_parrying lk_spiralpierce lk_tensionrelax lmn_abc_c_bow lmn_abc_dagger
lmn_ag_staff lmn_ag_wand lmn_bo_hall lmn_bo_sword lmn_cd_book lmn_cd_wand lmn_dk_lance lmn_dk_sword
lmn_em_book lmn_em_s_book lmn_hn_sword lmn_hn_wand lmn_ig_spear lmn_ig_sword lmn_iq_claw lmn_iq_knuckle
lmn_mt_axe lmn_mt_mace lmn_nw_gatling lmn_nw_pistol lmn_se_book_n lmn_se_book_s lmn_sh_f_foxtail lmn_sh_foxtail
lmn_shc_cakram lmn_shc_katar lmn_soa_stick lmn_soa_wand lmn_ss_m_humma lmn_ss_p_humma lmn_tr_harp lmn_tr_ribbon
lmn_tr_rope lmn_tr_violin lmn_wh_bow lmn_wh_c_bow ma_chargearrow ma_double ma_landmine ma_sandman
ma_sharpshooting ma_shower ma_skidtrap mc_cartdecorate mc_cartrevolution mc_cartrush mc_changecart mc_discount
mc_identify mc_inccarry mc_loud mc_loud_on mc_mammonite mc_overcharge mc_pushcart mc_vending
mc_zenyrain mer_autoberserk mer_benediction mer_blessing mer_compress mer_crash mer_decagi mer_estimation
mer_incagi mer_invincibleoff2 mer_kyrie mer_lexdivina mer_magnificat mer_mentalcure mer_provoke mer_quicken
mer_recuperate mer_regain mer_scapegoat mer_sight mer_tender mg_coldbolt mg_energycoat mg_fireball
mg_firebolt mg_firewall mg_frostdiver mg_lightningbolt mg_napalmbeat mg_sight mg_soulstrike mg_srecovery
mg_stonecurse mg_thunderstorm mh_absolute_zephyr mh_angriffs_modus mh_blast_forge mh_blazing_and_furious mh_blazing_lava mh_brushup_claw
mh_cbc mh_classy_flutter mh_eqc mh_eraser_cutter mh_glanzen_spies mh_goldene_ferse mh_goldene_tone mh_granitic_armor
mh_heilige_pferd mh_heilige_stange mh_lava_slide mh_licht_gehorn mh_light_of_regene mh_magma_flow mh_midnight_frenzy mh_needle_of_paralyze
mh_needle_stinger mh_overed_boost mh_p89_ad mh_p89_os mh_pain_killer mh_poison_mist mh_polishing_needle mh_pyroclastic
mh_silent_breeze mh_silvervein_rush mh_sonic_claw mh_sonic_craw mh_stahl_horn mh_steinwand mh_style_change mh_summon_legion
mh_tempering mh_the_one_fighter_rises mh_tinder_breaker mh_toxin_of_mandara mh_twister_cutter mh_volcanic_ash mh_xeno_slasher mi_rush_windmill
ml_autoguard ml_defender mo_absorbspirits mo_balkyoung mo_bladestop mo_bodyrelocation mo_callspirits mo_chaincombo
mo_combofinish mo_dodge mo_explosionspirits mo_extremityfist mo_fingeroffensive mo_investigate mo_ironhand mo_kitranslation
mo_spiritsrecovery mo_steelbody mo_tripleattack ms_bash ms_berserk ms_bowlingbash ms_magnum ms_parrying
ms_reflectshield mt_a_machine mt_abr_m mt_axe_stomp mt_d_machine mt_energy_cannonade mt_m_machine mt_mighty_smash
mt_powerful_swing mt_rush_quake mt_rush_strike mt_spark_blaster mt_summon_abr_battle_warior mt_summon_abr_dual_cannon mt_summon_abr_infinity mt_summon_abr_mother_net
mt_triple_laser mt_twoaxedef nc_acceleration nc_analyze nc_armscannon nc_axeboomerang nc_axetornado nc_b_sideslide
nc_boostknuckle nc_coldslower nc_disjoint nc_emergencycool nc_f_sideslide nc_flamelauncher nc_hovering nc_infraredscan
nc_madolicence nc_magicdecoy nc_magma_eruption nc_magneticfield nc_mainframe nc_neutralbarrier nc_pilebunker nc_powerswing
nc_repair nc_researchfe nc_selfdestruction nc_shapeshift nc_silversniper nc_stealthfield nc_trainigaxe nc_trainingaxe
nc_vulcanarm nj_bakuenryu nj_bunsinjyutsu nj_huujin nj_huuma nj_hyousensou nj_issen nj_kaensin
nj_kamaitachi nj_kasumikiri nj_kirikage nj_kouenka nj_kunai nj_nen nj_ninpou nj_raigekisai
nj_shadowjump nj_suiton nj_syuriken nj_tatamigaeshi nj_tobidougu nj_utsusemi nj_zenynage nw_auto_firing_launcher
nw_basic_grenade nw_grenade nw_grenade_box nw_grenade_fragment nw_grenade_mastery nw_grenades_dropping nw_hasty_fire_in_the_hole nw_hidden_card
nw_intensive_aim nw_magazine_for_one nw_midnight_fallen nw_mission_bombard nw_only_one_bullet nw_p_f_i nw_spiral_shooting nw_the_vigilante_at_night
nw_wild_fire nw_wild_shot ob_akaitsuki ob_oborogensou ob_zangetsu pa_gospel pa_pressure pa_sacrifice
pa_shieldchain pf_doublecasting pf_fogwall pf_hpconversion pf_memorize pf_soulburn pf_soulchange pf_spiderweb
pow_orb pr_aspersio pr_benedictio pr_brandishspear pr_gloria pr_impositio pr_kyrie pr_lexaeterna
pr_lexdivina pr_macemastery pr_magnificat pr_magnus pr_redemptio pr_safetywall pr_sanctuary pr_slowpoison
pr_strecovery pr_suffragium pr_turnundead pty_assumptio pty_bless pty_blessbox pty_inc_agi ra_aimedbolt
ra_arrowstorm ra_camouflage ra_clusterbomb ra_cobalttrap ra_detonator ra_electricshocker ra_erectricshork ra_fearbreeze
ra_firingtrap ra_iceboundtrap ra_magentatrap ra_maizetrap ra_rangermain ra_researchtrap ra_sensitivekeen ra_toothofwug
ra_unlimit ra_verduretrap ra_wugbite ra_wugdash ra_wugmastery ra_wugrider ra_wugstrike rg_backstap
rg_cleaner rg_closeconfine rg_compulsion rg_flaggraffiti rg_gangster rg_graffiti rg_intimidate rg_plagiarism
rg_raid rg_snatcher rg_stealcoin rg_striparmor rg_striphelm rg_stripshield rg_stripweapon rg_tunneldrive
rk_abundance rk_crushstrike rk_deathbound rk_dragonbreath rk_dragonhowling rk_dragontraining rk_enchantblade rk_fightingspirit
rk_giantgrowth rk_hundredspear rk_ignitionbreak rk_millenniumshield rk_phantomthrust rk_refresh rk_runemastery rk_sonicwave
rk_stonehardskin rk_stormblast rk_vitalityactivation rk_windcutter rl_am_blast rl_b_trap rl_banishing_buster rl_c_marker
rl_d_tail rl_e_chain rl_fallen_angel rl_fire_rain rl_firedance rl_flicker rl_h_mine rl_hammer_of_god
rl_heat_barrel rl_mass_spiral rl_p_alter rl_qd_shot rl_richs_coin rl_s_storm rl_slugshot rs_b_bow
sa_abracadabra sa_advancedbook sa_autospell sa_castcancel sa_createcon sa_deluge sa_dragonology sa_elementfire
sa_elementground sa_elementwater sa_elementwind sa_flamelauncher sa_freecast sa_frostweapon sa_landprotector sa_lightningloader
sa_magicrod sa_seismicweapon sa_spellbreaker sa_violentgale sa_volcano sc_autoshadowspell sc_bloodylust sc_bodypaint
sc_chaospanic sc_deadlyinfect sc_dimensiondoor sc_enervation sc_escape sc_fatalmenace sc_feintbomb sc_groomy
sc_ignorance sc_invisibility sc_laziness sc_maelstrom sc_manhole sc_reproduce sc_shadowform sc_stripaccessary
sc_triangleshot sc_unlucky sc_weakness sg_devil sg_feel sg_fusion sg_hate sg_knowledge
sg_moon_anger sg_moon_bless sg_moon_comfort sg_moon_warm sg_star_anger sg_star_bless sg_star_comfort sg_star_warm
sg_sun_anger sg_sun_bless sg_sun_comfort sg_sun_warm sh_blessing_of_mystical_creatures sh_chul_ho_battering sh_chul_ho_sonic_claw sh_colors_of_hyun_rok
sh_commune_with_chul_ho sh_commune_with_hyun_rok sh_commune_with_ki_sul sh_hogogong_strike sh_howling_of_chul_ho sh_hyun_rok_cannon sh_hyun_rok_spirit_power sh_hyun_roks_breeze
sh_ki_sul_rampage sh_ki_sul_water_spraying sh_marine_festival_of_ki_sul sh_mystical_creature_mastery sh_sandy_festival_of_ki_sul sh_temporary_communion shc_cross_slash shc_dancing_knife
shc_enchanting_shadow shc_eternal_slash shc_fatal_shadow_crow shc_impact_crater shc_potent_venom shc_savage_impact shc_shadow_exceed shc_shadow_sense
shc_shadow_stab sins_axe sins_blade_one sj_bookofcreatingstar sj_bookofdimension sj_document sj_fallingstar sj_flashkick
sj_fullmoonkick sj_lightofmoon sj_lightofstar sj_lightofsun sj_lunarstance sj_newmoonkick sj_novaexplosing sj_prominencekick
sj_purify sj_solarburst sj_staremperor sj_starstance sj_sunstance sj_universestance ske_all_in_the_sky ske_dawn_break
ske_enchanting_sky ske_midnight_kick ske_noon_blast ske_rising_moon ske_rising_sun ske_rsing_moon ske_sky_mastery ske_sky_moon
ske_sky_sun ske_star_burst ske_star_cannon ske_star_light_kick ske_sunset_blast ske_twinkling_galaxy ske_war_book_mastery sl_alchemist
sl_assasin sl_blacksmith sl_crusader sl_high sl_hunter sl_kaahi sl_kaina sl_kaite
sl_kaizel sl_kaupe sl_knight sl_monk sl_priest sl_rogue sl_sage sl_ska
sl_ske sl_sma sl_soullinker sl_star sl_stin sl_stun sl_supernovice sl_swoo
sl_wizard sm_autoberserk sm_bash sm_endure sm_fatalblow sm_magnum sm_movingrecovery sm_provoke
sm_recovery sm_shieldbash sm_sword sm_twohand sn_falconassault sn_sharpshooting sn_sight sn_windwalk
so_arrullo so_cloud_kill so_diamonddust so_earth_insignia so_earthgrave so_el_action so_el_analysis so_el_control
so_el_cure so_el_sympathy so_electricwalk so_elemental_shield so_fire_insignia so_firewalk so_poison_buster so_psychic_wave
so_spellfist so_striking so_summon_agni so_summon_aqua so_summon_tera so_summon_ventus so_vacuum_extreme so_varetyr_spear
so_warmer so_water_insignia so_wind_insignia soa_charm soa_charm_bundle soa_circle_of_directions_and_elementals soa_exorcism_of_malicious_soul soa_soul_gathering
soa_soul_mastery soa_soul_of_heaven_and_earth soa_talisman_mastery soa_talisman_of_black_tortoise soa_talisman_of_blue_dragon soa_talisman_of_five_elements soa_talisman_of_four_bearing_god soa_talisman_of_magician
soa_talisman_of_protection soa_talisman_of_red_phoenix soa_talisman_of_soul_stealing soa_talisman_of_warrior soa_talisman_of_white_tiger soa_totem_of_tutelary sp_amethyst_fragment sp_cor_core
sp_curseexplosion sp_kaute sp_sha sp_soulcollect sp_soulcurse sp_souldivision sp_soulenergy sp_soulexplosion
sp_soulfairy sp_soulfalcon sp_soulgolem sp_soulreaper sp_soulrevolve sp_soulshadow sp_soulunity sp_spa
sp_swhoo spl_meteorite_fragment spl_orb sr_assimilatepower sr_crescentelbow sr_cursedcircle sr_dragoncombo sr_earthshaker
sr_fallenempire sr_flashcombo sr_gateofhell sr_gentletouch_change sr_gentletouch_cure sr_gentletouch_energygain sr_gentletouch_quiet sr_gentletouch_revitalize
sr_howlingoflion sr_knucklearrow sr_lightningwalk sr_powervelocity sr_raisingdragon sr_rampageblaster sr_rideinlightning sr_skynetblow
sr_tigercannon sr_windmill ss_akumukesu ss_ankokuryuuakumu ss_antenpou ss_b_book ss_charm ss_charm_box
ss_charm_f ss_charm_f_box ss_charm_g ss_charm_g_box ss_charm_l ss_charm_l_box ss_charm_w ss_charm_w_box
ss_four_charm ss_fuumakouchiku ss_fuumashouaku ss_hitouakumu ss_kageakumu ss_kagegari ss_kagegissen ss_kagenomai
ss_kinryuuhou ss_kunaikaiten ss_kunaikussetsu ss_kunaiwaikyoku ss_raidenpou ss_reiketsuhou ss_scroll_tw ss_sekienhou
ss_shimiru ss_shinkirou ss_tokedasu st_chasewalk st_fullstrip st_preserve st_rejectsword st_stealbackpack
star_armor_of_pow star_armor_of_sta star_cluster_of_con star_cluster_of_crt star_cluster_of_int star_cluster_of_luk star_cluster_of_pow star_cluster_of_res
star_cluster_of_spl star_cluster_of_sta star_cluster_of_str star_cluster_of_wis star_effect_j star_force_ring_lt star_force_ring_tw star_of_masterarcher
star_of_mettle star_of_sharp star_of_speed star_of_spell star_of_spirit star_of_vital star_robe_of_spl star_robe_of_wis
star_suit_of_con star_suit_of_crt su_arclousedash su_basic_skill su_bite su_bunchofshrimp su_chattering su_cn_meteor
su_cn_powdering su_freshshrimp su_grooming su_hide su_hiss su_lope su_lunaticcarrotbeat su_meowmeow
su_nyanggrass su_pickypeck su_powerofflock su_powerofland su_poweroflife su_powerofsea su_purring su_scaroftarou
su_scratch su_shrimparty su_soulattack su_spiritofland su_spiritoflife su_spiritofsea su_spritemable su_stoop
su_sv_roottwist su_sv_stemspear su_svg_spirit su_tunabelly su_tunaparty tf_backsliding tf_caltrops tf_detoxify
tf_double tf_fanofknives tf_hiding tf_miss tf_pickstone tf_poison tf_poisonbomb tf_shadowstep
tf_sprinklesand tf_throwstone tk_counter tk_dodge tk_downkick tk_highjump tk_hptime tk_jumpkick
tk_mission tk_power tk_readycounter tk_readydown tk_readystorm tk_readyturn tk_run tk_sevenwind
tk_skills tk_sptime tk_stormkick tk_tower tk_turnkick tk_ups tr_ain_rhapsody tr_gef_nocturn
tr_jawaii_serenade tr_kvasir_sonata tr_metalic_fury tr_musical_interlude tr_mystic_symphony tr_nipelheim_requiem tr_pron_march tr_retrospection
tr_rhythmical_wave tr_rhythmshooting tr_roki_capriccio tr_roseblossom tr_soundblend tr_stage_manner wa_swing_dance war_axe_il
wh_advanced_trap wh_calamitygale wh_crescive_bolt wh_deepblindtrap wh_flametrap wh_galestorm wh_hawk_m wh_hawkboomerang
wh_hawkrush wh_naturefriendly wh_solidtrap wh_swifttrap wh_wild_walk wh_wind_sign wl_chainlightning wl_chainlightning_atk
wl_comet wl_crimsonrock wl_drainlife wl_earthstrain wl_eathstrain wl_freeze_sp wl_frostmisty wl_hellinferno
wl_jackfrost wl_marshofabyss wl_radius wl_reading_sb wl_recognizedspell wl_recognizespell wl_release wl_siennaexecrate
wl_soulexpansion wl_spellfrozen wl_stasis wl_summon_atk_fire wl_summon_atk_ground wl_summon_atk_water wl_summon_atk_wind wl_summonbl
wl_summonfb wl_summonstone wl_summonwb wl_telekinesis_intense wl_tetravortex wl_tetravortex_fire wl_tetravortex_ground wl_tetravortex_water
wl_tetravortex_wind wl_whiteimprison wm_beyond_of_warcry wm_dance_with_wug wm_deadhillhere wm_dominion_impulse wm_frigg_song wm_gloomyday
wm_great_echo wm_lerads_dew wm_lesson wm_lullaby_deepsleep wm_melodyofsink wm_metalicsound wm_poemofnetherworld wm_randomizespell
wm_reverberation wm_saturday_night_fever wm_severe_rainstorm wm_sircleofnature wm_song_of_mana wm_sound_of_destruction wm_unlimited_humming_voice wm_voiceofsiren
ws_cartboost ws_carttermination ws_createcoin ws_createnugget ws_meltdown ws_overthrustmax ws_systemcreate ws_weaponrefine
wz_earthspike wz_estimation wz_fireivy wz_firepillar wz_frostnova wz_heaven wz_heavendrive wz_icewall
wz_jupitel wz_lord wz_meteor wz_meteorstorm wz_quagmire wz_sightblaster wz_sightrasher wz_stormgust
wz_vermilion wz_waterball wz_yupitel
`.trim().split(/\s+/);
const itemPaths=`
items/1101.png items/1101_art.png items/1104.png items/1104_art.png items/1105.png items/1105_art.png
items/1107.png items/1107_art.png items/1108.png items/1108_art.png items/1110.png items/1110_art.png
items/1111.png items/1111_art.png items/1114.png items/1114_art.png items/1117.png items/1117_art.png
items/1119.png items/1119_art.png items/1124.png items/1124_art.png items/1125.png items/1125_art.png
items/1126.png items/1126_art.png items/1127.png items/1127_art.png items/1128.png items/1128_art.png
items/1131.png items/1131_art.png items/1133.png items/1133_art.png items/1135.png items/1135_art.png
items/1136.png items/1136_art.png items/1137.png items/1137_art.png items/1138.png items/1138_art.png
items/1139.png items/1139_art.png items/1141.png items/1141_art.png items/1142.png items/1142_art.png
items/1143.png items/1143_art.png items/1148.png items/1148_art.png items/1152.png items/1155.png
items/1155_art.png items/1158.png items/1158_art.png items/1162.png items/1162_art.png items/1163.png
items/1163_art.png items/1164.png items/1164_art.png items/1165.png items/1165_art.png items/1167.png
items/1167_art.png items/1168.png items/1168_art.png items/1169.png items/1169_art.png items/1170.png
items/1170_art.png items/1171.png items/1171_art.png items/1175.png items/1175_art.png items/1180.png
items/1180_art.png items/1181.png items/1181_art.png items/1182.png items/1182_art.png items/1185.png
items/1185_art.png items/1186.png items/1186_art.png items/1187.png items/1187_art.png items/1189.png
items/1189_art.png items/1201.png items/1201_art.png items/1202.png items/1202_art.png items/1207.png
items/1207_art.png items/1208.png items/1208_art.png items/1210.png items/1210_art.png items/1211.png
items/1211_art.png items/1214.png items/1214_art.png items/1216.png items/1216_art.png items/1217.png
items/1217_art.png items/1219.png items/1219_art.png items/1220.png items/1220_art.png items/1222.png
items/1222_art.png items/1228.png items/1228_art.png items/1229.png items/1229_art.png items/1230.png
items/1230_art.png items/1231.png items/1231_art.png items/1232.png items/1232_art.png items/1233.png
items/1233_art.png items/1234.png items/1234_art.png items/1236.png items/1236_art.png items/1237.png
items/1237_art.png items/1238.png items/1238_art.png items/1239.png items/1239_art.png items/1241.png
items/1241_art.png items/1244.png items/1244_art.png items/1250.png items/1250_art.png items/1252.png
items/1252_art.png items/1253.png items/1253_art.png items/1254.png items/1254_art.png items/1256.png
items/1256_art.png items/1258.png items/1258_art.png items/1259.png items/1259_art.png items/1260.png
items/1260_art.png items/1261.png items/1261_art.png items/1262.png items/1262_art.png items/1263.png
items/1263_art.png items/1264.png items/1264_art.png items/1265.png items/1265_art.png items/1268.png
items/1268_art.png items/1269.png items/1269_art.png items/1270.png items/1270_art.png items/1271.png
items/1271_art.png items/1273.png items/1273_art.png items/1274.png items/1274_art.png items/1275.png
items/1275_art.png items/1276.png items/1276_art.png items/1279.png items/1279_art.png items/1280.png
items/1280_art.png items/1281.png items/1281_art.png items/1282.png items/1282_art.png items/1283.png
items/1283_art.png items/1284.png items/1284_art.png items/1285.png items/1285_art.png items/1290.png
items/1290_art.png items/1291.png items/1291_art.png items/13001.png items/13001_art.png items/13002.png
items/13002_art.png items/13004.png items/13004_art.png items/13005.png items/13005_art.png items/13006.png
items/13006_art.png items/13007.png items/13007_art.png items/13008.png items/13008_art.png items/13009.png
items/13009_art.png items/1301.png items/13011.png items/13011_art.png items/13013.png items/13013_art.png
items/13015.png items/13015_art.png items/1301_art.png items/1302.png items/13026.png items/13026_art.png
items/13027.png items/13027_art.png items/1302_art.png items/1303.png items/13034.png items/13034_art.png
items/13035.png items/13035_art.png items/1303_art.png items/1304.png items/13046.png items/13046_art.png
items/13047.png items/13047_art.png items/1304_art.png items/1305.png items/1305_art.png items/1306.png
items/13061.png items/13061_art.png items/1306_art.png items/1307.png items/13078.png items/13078_art.png
items/1307_art.png items/1308.png items/1308_art.png items/1309.png items/1310.png items/13100.png
items/13100_art.png items/13101.png items/13101_art.png items/13102.png items/13102_art.png items/13103.png
items/13103_art.png items/13104.png items/13104_art.png items/13105.png items/13105_art.png items/13106.png
items/13106_art.png items/13107.png items/13107_art.png items/13108.png items/13108_art.png items/13109.png
items/13109_art.png items/1310_art.png items/1311.png items/13110.png items/13110_art.png items/13112.png
items/13112_art.png items/13113.png items/13113_art.png items/1311_art.png items/1312.png items/1312_art.png
items/13150.png items/13150_art.png items/13151.png items/13151_art.png items/13153.png items/13153_art.png
items/13154.png items/13154_art.png items/13155.png items/13155_art.png items/13156.png items/13156_art.png
items/13157.png items/13157_art.png items/13160.png items/13160_art.png items/13161.png items/13161_art.png
items/13162.png items/13162_art.png items/13163.png items/13163_art.png items/13164.png items/13164_art.png
items/13165.png items/13165_art.png items/13166.png items/13166_art.png items/13167.png items/13167_art.png
items/13168.png items/13168_art.png items/13169.png items/13169_art.png items/13170.png items/13170_art.png
items/13171.png items/13171_art.png items/13173.png items/13173_art.png items/13175.png items/13175_art.png
items/13176.png items/13176_art.png items/13178.png items/13178_art.png items/13180.png items/13180_art.png
items/13181.png items/13181_art.png items/13186.png items/13186_art.png items/1319.png items/1319_art.png
items/13300.png items/13300_art.png items/13301.png items/13301_art.png items/13302.png items/13302_art.png
items/13303.png items/13303_art.png items/13304.png items/13304_art.png items/13305.png items/13305_art.png
items/13306.png items/13306_art.png items/13307.png items/13307_art.png items/13308.png items/13308_art.png
items/13309.png items/13309_art.png items/13310.png items/13310_art.png items/13311.png items/13311_art.png
items/13312.png items/13312_art.png items/13313.png items/13313_art.png items/13314.png items/13314_art.png
items/13315.png items/13315_art.png items/13316.png items/13316_art.png items/13317.png items/13317_art.png
items/13404.png items/13404_art.png items/1341.png items/13412.png items/13412_art.png items/13413.png
items/13413_art.png items/13414.png items/13414_art.png items/1341_art.png items/13469.png items/13469_art.png
items/1351.png items/1351_art.png items/1355.png items/1357.png items/1357_art.png items/1358.png
items/1358_art.png items/1363.png items/1363_art.png items/1364.png items/1364_art.png items/1365.png
items/1365_art.png items/1366.png items/1366_art.png items/1369.png items/1369_art.png items/1370.png
items/1370_art.png items/1375.png items/1375_art.png items/1376.png items/1376_art.png items/1377.png
items/1377_art.png items/1383.png items/1383_art.png items/1384.png items/1384_art.png items/1385.png
items/1385_art.png items/1387.png items/1387_art.png items/1393.png items/1393_art.png items/1401.png
items/1401_art.png items/1402.png items/1402_art.png items/1405.png items/1407.png items/1408.png
items/1408_art.png items/1411.png items/1411_art.png items/1413.png items/1413_art.png items/1415.png
items/1415_art.png items/1416.png items/1416_art.png items/1417.png items/1417_art.png items/1420.png
items/1420_art.png items/1421.png items/1421_art.png items/1422.png items/1422_art.png items/1425.png
items/1425_art.png items/1426.png items/1426_art.png items/1433.png items/1433_art.png items/1435.png
items/1435_art.png items/1452.png items/1458.png items/1458_art.png items/1460.png items/1466.png
items/1466_art.png items/1468.png items/1468_art.png items/1469.png items/1469_art.png items/1470.png
items/1470_art.png items/1471.png items/1471_art.png items/1472.png items/1472_art.png items/1473.png
items/1473_art.png items/1474.png items/1474_art.png items/1475.png items/1475_art.png items/1476.png
items/1476_art.png items/1477.png items/1477_art.png items/1478.png items/1478_art.png items/1484.png
items/1484_art.png items/1490.png items/1490_art.png items/15000.png items/15000_art.png items/15008.png
items/15008_art.png items/1501.png items/15014.png items/15014_art.png items/1501_art.png items/1502.png
items/1502_art.png items/15036.png items/15036_art.png items/15039.png items/15039_art.png items/1504.png
items/1504_art.png items/1505.png items/15051.png items/15051_art.png items/15055.png items/15055_art.png
items/1505_art.png items/15068.png items/15068_art.png items/1511.png items/1511_art.png items/1513.png
items/1513_art.png items/1517.png items/1517_art.png items/1519.png items/1519_art.png items/1520.png
items/1520_art.png items/1522.png items/1522_art.png items/1523.png items/1523_art.png items/1524.png
items/1524_art.png items/1525.png items/1525_art.png items/1526.png items/1526_art.png items/1527.png
items/1527_art.png items/1528.png items/1528_art.png items/1529.png items/1529_art.png items/1530.png
items/1530_art.png items/1531.png items/1531_art.png items/1532.png items/1532_art.png items/1534.png
items/1534_art.png items/15378.png items/15378_art.png items/15383.png items/15383_art.png items/1539.png
items/15390.png items/15390_art.png items/1539_art.png items/1541.png items/1541_art.png items/1542.png
items/1542_art.png items/1544.png items/1544_art.png items/1546.png items/1546_art.png items/1548.png
items/1548_art.png items/1549.png items/1549_art.png items/1550.png items/1550_art.png items/1551.png
items/1551_art.png items/1552.png items/1552_art.png items/1553.png items/1553_art.png items/1554.png
items/1554_art.png items/1555.png items/1555_art.png items/1556.png items/1556_art.png items/1557.png
items/1557_art.png items/1558.png items/1558_art.png items/1559.png items/1559_art.png items/1560.png
items/1560_art.png items/1561.png items/1561_art.png items/1562.png items/1562_art.png items/1564.png
items/1564_art.png items/1565.png items/1565_art.png items/1568.png items/1568_art.png items/1569.png
items/1569_art.png items/1571.png items/1571_art.png items/1572.png items/1572_art.png items/1573.png
items/1573_art.png items/1574.png items/1574_art.png items/1575.png items/1575_art.png items/1576.png
items/1576_art.png items/1577.png items/1577_art.png items/1578.png items/1578_art.png items/1579.png
items/1579_art.png items/1580.png items/1580_art.png items/1584.png items/1584_art.png items/16000.png
items/16000_art.png items/16001.png items/16001_art.png items/1601.png items/1601_art.png items/1602.png
items/1602_art.png items/1604.png items/1604_art.png items/1607.png items/1607_art.png items/1610.png
items/1610_art.png items/1613.png items/1613_art.png items/1614.png items/1614_art.png items/1615.png
items/1615_art.png items/1616.png items/1616_art.png items/1617.png items/1617_art.png items/1621.png
items/1621_art.png items/1624.png items/1624_art.png items/1626.png items/1626_art.png items/1629.png
items/1629_art.png items/1630.png items/1630_art.png items/1631.png items/1631_art.png items/1632.png
items/1632_art.png items/1636.png items/1636_art.png items/1637.png items/1637_art.png items/1640.png
items/1640_art.png items/1642.png items/1642_art.png items/1643.png items/1643_art.png items/1646.png
items/1646_art.png items/1648.png items/1648_art.png items/1659.png items/1659_art.png items/1701.png
items/1701_art.png items/1702.png items/1702_art.png items/1704.png items/1704_art.png items/1708.png
items/1708_art.png items/1711.png items/1711_art.png items/1715.png items/1715_art.png items/1716.png
items/1716_art.png items/1718.png items/1718_art.png items/1719.png items/1719_art.png items/1720.png
items/1720_art.png items/1721.png items/1721_art.png items/1722.png items/1722_art.png items/1723.png
items/1723_art.png items/1725.png items/1725_art.png items/1727.png items/1727_art.png items/1729.png
items/1729_art.png items/1730.png items/1730_art.png items/1731.png items/1731_art.png items/1732.png
items/1732_art.png items/1733.png items/1733_art.png items/1734.png items/1734_art.png items/1736.png
items/1736_art.png items/1737.png items/1737_art.png items/1740.png items/1740_art.png items/1741.png
items/1741_art.png items/1743.png items/1743_art.png items/1744.png items/1744_art.png items/1745.png
items/1745_art.png items/1800.png items/1800_art.png items/1801.png items/1801_art.png items/1802.png
items/1802_art.png items/1803.png items/1803_art.png items/1804.png items/1804_art.png items/1805.png
items/1805_art.png items/1806.png items/1806_art.png items/1807.png items/1807_art.png items/1808.png
items/1808_art.png items/1809.png items/1809_art.png items/1810.png items/1810_art.png items/1811.png
items/18111.png items/18111_art.png items/1811_art.png items/1812.png items/1812_art.png items/1813.png
items/1813_art.png items/1814.png items/1814_art.png items/1815.png items/1815_art.png items/1816.png
items/1816_art.png items/1817.png items/1817_art.png items/1818.png items/1818_art.png items/1819.png
items/1819_art.png items/1820.png items/1820_art.png items/1821.png items/1821_art.png items/1822.png
items/1822_art.png items/1823.png items/1823_art.png items/1824.png items/1824_art.png items/1825.png
items/1825_art.png items/1826.png items/1826_art.png items/1827.png items/1827_art.png items/1828.png
items/1828_art.png items/1829.png items/1829_art.png items/1830.png items/1830_art.png items/1831.png
items/1831_art.png items/1832.png items/1832_art.png items/1833.png items/1833_art.png items/1834.png
items/1834_art.png items/1836.png items/1836_art.png items/1837.png items/1837_art.png items/1839.png
items/1839_art.png items/1846.png items/1846_art.png items/18505.png items/18505_art.png items/18537.png
items/18537_art.png items/18612.png items/18612_art.png items/18613.png items/18613_art.png items/1862.png
items/1862_art.png items/18656.png items/18656_art.png items/1866.png items/1866_art.png items/1867.png
items/1867_art.png items/18691.png items/18691_art.png items/1870.png items/1870_art.png items/18776.png
items/18776_art.png items/18941.png items/18941_art.png items/1901.png items/1901_art.png items/1902.png
items/1902_art.png items/1904.png items/1904_art.png items/1905.png items/1905_art.png items/1908.png
items/1908_art.png items/1909.png items/1909_art.png items/1910.png items/1910_art.png items/1912.png
items/1912_art.png items/1913.png items/1913_art.png items/1914.png items/1914_art.png items/1915.png
items/1915_art.png items/1916.png items/1916_art.png items/1917.png items/1917_art.png items/1918.png
items/1918_art.png items/1919.png items/1919_art.png items/1920.png items/1920_art.png items/1923.png
items/1923_art.png items/1924.png items/1924_art.png items/1925.png items/1925_art.png items/1926.png
items/1926_art.png items/1927.png items/1927_art.png items/1928.png items/1928_art.png items/19295.png
items/19295_art.png items/1931.png items/1931_art.png items/1950.png items/1950_art.png items/1954.png
items/1954_art.png items/1956.png items/1956_art.png items/1957.png items/1957_art.png items/1958.png
items/1958_art.png items/1961.png items/1961_art.png items/1962.png items/1962_art.png items/1963.png
items/1963_art.png items/1964.png items/1964_art.png items/1965.png items/1965_art.png items/1966.png
items/1966_art.png items/1967.png items/1967_art.png items/1968.png items/1968_art.png items/1969.png
items/1969_art.png items/1970.png items/1970_art.png items/1971.png items/1971_art.png items/1972.png
items/1972_art.png items/1973.png items/1973_art.png items/1974.png items/1974_art.png items/1976.png
items/1976_art.png items/1977.png items/1977_art.png items/1978.png items/1978_art.png items/1979.png
items/1979_art.png items/1980.png items/1980_art.png items/1981.png items/1981_art.png items/2000.png
items/2000_art.png items/2001.png items/2001_art.png items/2002.png items/2002_art.png items/2003.png
items/2003_art.png items/2004.png items/2004_art.png items/2005.png items/2005_art.png items/2009.png
items/2009_art.png items/20710.png items/20710_art.png items/20935.png items/20935_art.png items/20939.png
items/20939_art.png items/20945.png items/20945_art.png items/2101.png items/2101_art.png items/2102.png
items/2102_art.png items/2103.png items/2103_art.png items/2104.png items/21055.png items/21055_art.png
items/2106.png items/2106_art.png items/2107.png items/2107_art.png items/2109.png items/2109_art.png
items/2110.png items/2110_art.png items/2111.png items/2111_art.png items/2114.png items/2114_art.png
items/2115.png items/2115_art.png items/2116.png items/2116_art.png items/2122.png items/2122_art.png
items/2124.png items/2124_art.png items/2125.png items/2125_art.png items/2129.png items/2129_art.png
items/2135.png items/2135_art.png items/2136.png items/2136_art.png items/2139.png items/2139_art.png
items/2145.png items/2145_art.png items/2153.png items/2153_art.png items/2159.png items/2159_art.png
items/2169.png items/2169_art.png items/2193_v2.png items/2193_v2_art.png items/2201.png items/22015.png
items/22015_art.png items/2201_art.png items/2203.png items/2203_art.png items/2205.png items/2205_art.png
items/2206.png items/2206_art.png items/2207.png items/2207_art.png items/2208.png items/2208_art.png
items/2209.png items/2209_art.png items/2210.png items/2210_art.png items/2211.png items/2211_art.png
items/2212.png items/2212_art.png items/2213.png items/2213_art.png items/2214.png items/2214_art.png
items/22199.png items/22199_art.png items/2220.png items/22204.png items/22204_art.png items/22206.png
items/22206_art.png items/2220_art.png items/2221.png items/2221_art.png items/2226.png items/2226_art.png
items/2234.png items/2234_art.png items/2235.png items/2235_art.png items/2236.png items/2236_art.png
items/2244.png items/2245.png items/2246.png items/2246_art.png items/2247.png items/2247_art.png
items/2248.png items/2248_art.png items/2250.png items/2250_art.png items/2251.png items/2251_art.png
items/2252.png items/2252_art.png items/2254.png items/2254_art.png items/2255.png items/2255_art.png
items/2256.png items/2256_art.png items/2257.png items/2257_art.png items/2258.png items/2258_art.png
items/2260.png items/2260_art.png items/2262.png items/2262_art.png items/2263.png items/2263_art.png
items/2264.png items/2264_art.png items/2266.png items/2266_art.png items/2267.png items/2267_art.png
items/2268.png items/2268_art.png items/2270.png items/2270_art.png items/2272.png items/2272_art.png
items/2274.png items/2274_art.png items/2277.png items/2277_art.png items/2278.png items/2278_art.png
items/2279.png items/2279_art.png items/2280.png items/2280_art.png items/2281.png items/2281_art.png
items/2282.png items/2282_art.png items/2283.png items/2283_art.png items/2284.png items/22847.png
items/22847_art.png items/2284_art.png items/2285.png items/2285_art.png items/2286.png items/2286_art.png
items/2287.png items/2287_art.png items/2288.png items/2288_art.png items/2289.png items/2289_art.png
items/2290.png items/2290_art.png items/2291.png items/2291_art.png items/2292.png items/2292_art.png
items/2294.png items/2294_art.png items/2296.png items/2296_art.png items/2297.png items/2297_art.png
items/2298.png items/2298_art.png items/2299.png items/2299_art.png items/2301.png items/2301_art.png
items/2302.png items/2302_art.png items/2303.png items/2303_art.png items/2304.png items/2304_art.png
items/2305.png items/2305_art.png items/2306.png items/2306_art.png items/2307.png items/2307_art.png
items/2308.png items/2308_art.png items/2310.png items/2310_art.png items/2311.png items/2311_art.png
items/2314.png items/2314_art.png items/2315.png items/2315_art.png items/2316.png items/2316_art.png
items/2317.png items/2317_art.png items/2318.png items/2318_art.png items/2319.png items/2319_art.png
items/2320.png items/2320_art.png items/2321.png items/2321_art.png items/2324.png items/2324_art.png
items/2327.png items/2327_art.png items/2329.png items/2329_art.png items/2330.png items/2330_art.png
items/2331.png items/2331_art.png items/2333.png items/2333_art.png items/2334.png items/2334_art.png
items/2335.png items/2335_art.png items/2336.png items/2336_art.png items/2337.png items/2337_art.png
items/2338.png items/2338_art.png items/2342.png items/2342_art.png items/2344.png items/2344_art.png
items/2353.png items/2353_art.png items/2354.png items/2354_art.png items/2355.png items/2355_art.png
items/2357.png items/2357_art.png items/2358.png items/2358_art.png items/2364.png items/2364_art.png
items/2365.png items/2365_art.png items/2366.png items/2366_art.png items/2367.png items/2367_art.png
items/2374.png items/2374_art.png items/2375.png items/2375_art.png items/2386.png items/2386_art.png
items/2388.png items/2388_art.png items/2389.png items/2389_art.png items/2401.png items/2401_art.png
items/2404.png items/2404_art.png items/2405.png items/2405_art.png items/2406.png items/2406_art.png
items/2407.png items/2407_art.png items/2408.png items/2408_art.png items/2410.png items/2410_art.png
items/2411.png items/2411_art.png items/2417.png items/2417_art.png items/2418.png items/2418_art.png
items/2419.png items/2419_art.png items/2420.png items/2420_art.png items/2421.png items/2421_art.png
items/2422.png items/2422_art.png items/2423.png items/2423_art.png items/2424.png items/2424_art.png
items/2425.png items/2425_art.png items/2426.png items/2426_art.png items/2432.png items/2432_art.png
items/2433.png items/2433_art.png items/2441.png items/2441_art.png items/2447.png items/2447_art.png
items/2450.png items/2450_art.png items/2459.png items/2459_art.png items/2467.png items/2467_art.png
items/2469.png items/2469_art.png items/2475.png items/2475_art.png items/2476.png items/2476_art.png
items/2477.png items/2477_art.png items/2478.png items/2478_art.png items/2480.png items/2480_art.png
items/2483.png items/2483_art.png items/2491.png items/2491_art.png items/2501.png items/2501_art.png
items/2503.png items/2503_art.png items/2504.png items/2504_art.png items/2505.png items/2505_art.png
items/2507.png items/2507_art.png items/2508.png items/2508_art.png items/2509.png items/2509_art.png
items/2511.png items/2511_art.png items/2513.png items/2513_art.png items/2515.png items/2515_art.png
items/2518.png items/2518_art.png items/2519.png items/2519_art.png items/2520.png items/2520_art.png
items/2521.png items/2521_art.png items/2524.png items/2524_art.png items/2529.png items/2529_art.png
items/2532.png items/2532_art.png items/2536.png items/2536_art.png items/2537.png items/2537_art.png
items/2542.png items/2542_art.png items/2544.png items/2544_art.png items/2546.png items/2546_art.png
items/2550.png items/2550_art.png items/2554.png items/2554_art.png items/2568.png items/2568_art.png
items/2570.png items/2570_art.png items/2574.png items/2574_art.png items/2575.png items/2575_art.png
items/2577.png items/2577_art.png items/2578.png items/2578_art.png items/2580.png items/2580_art.png
items/2581.png items/2581_art.png items/2589.png items/2589_art.png items/2590.png items/2590_art.png
items/26007.png items/26007_art.png items/2601.png items/2601_art.png items/2602.png items/2602_art.png
items/2603.png items/2603_art.png items/2604.png items/2604_art.png items/2605.png items/2605_art.png
items/2607.png items/2607_art.png items/2608.png items/2608_art.png items/2609.png items/2609_art.png
items/2610.png items/2610_art.png items/2611.png items/2611_art.png items/2612.png items/2612_art.png
items/2613.png items/26138.png items/26138_art.png items/2613_art.png items/2614.png items/2614_art.png
items/2615.png items/2615_art.png items/2616.png items/2616_art.png items/2617.png items/2617_art.png
items/2618.png items/2618_art.png items/2619.png items/2619_art.png items/2620.png items/2620_art.png
items/2621.png items/2621_art.png items/2627.png items/2627_art.png items/2629.png items/2629_art.png
items/2630.png items/2630_art.png items/2635.png items/2635_art.png items/2636.png items/2636_art.png
items/2637.png items/2637_art.png items/2638.png items/2638_art.png items/2639.png items/2639_art.png
items/2645.png items/2645_art.png items/2647.png items/2647_art.png items/2648.png items/2648_art.png
items/2649.png items/2649_art.png items/2654.png items/2654_art.png items/2664.png items/2664_art.png
items/2675.png items/2675_art.png items/2677.png items/2677_art.png items/2678.png items/2678_art.png
items/2679.png items/2679_art.png items/2680.png items/2680_art.png items/2683.png items/2683_art.png
items/2700.png items/2700_art.png items/2718.png items/2718_art.png items/2728.png items/2728_art.png
items/2729.png items/2729_art.png items/2732.png items/2732_art.png items/2743.png items/2743_art.png
items/2747.png items/2747_art.png items/2748.png items/2748_art.png items/2749.png items/2749_art.png
items/2762.png items/2762_art.png items/2779.png items/2779_art.png items/2780.png items/2780_art.png
items/2788.png items/2788_art.png items/2790.png items/2790_art.png items/2802.png items/28023.png
items/28023_art.png items/2802_art.png items/28223.png items/28223_art.png items/28224.png items/28224_art.png
items/2858.png items/2858_art.png items/2861.png items/2861_art.png items/2883.png items/2883_art.png
items/2887.png items/2887_art.png items/28907_v2.png items/28907_v2_art.png items/2891.png items/2891_art.png
items/2894.png items/2894_art.png items/2907.png items/2907_art.png items/2910.png items/2910_art.png
items/2911.png items/2911_art.png items/2957.png items/2957_art.png items/32027.png items/32027_art.png
items/32221.png items/32221_art.png items/5002.png items/5002_art.png items/5003.png items/5003_art.png
items/5008.png items/5008_art.png items/5012.png items/5012_art.png items/5013.png items/5013_art.png
items/5017.png items/5017_art.png items/5019.png items/5019_art.png items/5022.png items/5022_art.png
items/5024.png items/5024_art.png items/5025.png items/5025_art.png items/5028.png items/5028_art.png
items/5030.png items/5030_art.png items/5031.png items/5031_art.png items/5034.png items/5034_art.png
items/5035.png items/5035_art.png items/5038.png items/5038_art.png items/5042.png items/5042_art.png
items/5043.png items/5043_art.png items/5045.png items/5045_art.png items/5046.png items/5046_art.png
items/5047.png items/5047_art.png items/5048.png items/5048_art.png items/5051.png items/5051_art.png
items/5053.png items/5053_art.png items/5059.png items/5059_art.png items/5060.png items/5060_art.png
items/5064.png items/5064_art.png items/5066.png items/5066_art.png items/5068.png items/5068_art.png
items/5069.png items/5069_art.png items/5072.png items/5072_art.png items/5074.png items/5074_art.png
items/5084.png items/5084_art.png items/5086.png items/5086_art.png items/5087.png items/5087_art.png
items/5091.png items/5091_art.png items/5093.png items/5093_art.png items/5096.png items/5096_art.png
items/5098.png items/5098_art.png items/5103.png items/5103_art.png items/5104.png items/5104_art.png
items/5111.png items/5111_art.png items/5113.png items/5113_art.png items/5115.png items/5115_art.png
items/5121.png items/5121_art.png items/5122.png items/5122_art.png items/5124.png items/5124_art.png
items/5125.png items/5125_art.png items/5126.png items/5126_art.png items/5127.png items/5127_art.png
items/5128.png items/5128_art.png items/5130.png items/5130_art.png items/5136.png items/5136_art.png
items/5138.png items/5138_art.png items/5141.png items/5141_art.png items/5142.png items/5142_art.png
items/5143.png items/5143_art.png items/5152.png items/5152_art.png items/5162.png items/5162_art.png
items/5166.png items/5166_art.png items/5169.png items/5169_art.png items/5170.png items/5170_art.png
items/5171.png items/5171_art.png items/5177.png items/5177_art.png items/5197.png items/5197_art.png
items/5204.png items/5204_art.png items/5210.png items/5210_art.png items/5211.png items/5211_art.png
items/5212.png items/5212_art.png items/5214.png items/5214_art.png items/5225.png items/5225_art.png
items/5226.png items/5226_art.png items/5227.png items/5227_art.png items/5252.png items/5252_art.png
items/5263.png items/5263_art.png items/5271.png items/5271_art.png items/5284.png items/5284_art.png
items/5292.png items/5292_art.png items/5293.png items/5293_art.png items/5302.png items/5302_art.png
items/5362.png items/5362_art.png items/5367.png items/5367_art.png items/5371.png items/5371_art.png
items/5381.png items/5381_art.png items/5382.png items/5382_art.png items/5384.png items/5384_art.png
items/5398.png items/5398_art.png items/5420.png items/5420_art.png items/5421.png items/5421_art.png
items/5436.png items/5436_art.png items/5441.png items/5441_art.png items/5445.png items/5445_art.png
items/5457.png items/5457_art.png items/5482.png items/5482_art.png items/5495.png items/5495_art.png
items/5497.png items/5497_art.png items/5502.png items/5502_art.png items/5531.png items/5531_art.png
items/5548.png items/5548_art.png items/5573.png items/5573_art.png items/5579.png items/5579_art.png
items/5594.png items/5594_art.png items/560004.png items/560004_art.png items/560072.png items/560072_art.png
items/5654.png items/5654_art.png items/5690.png items/5690_art.png items/570002.png items/570002_art.png
items/5738.png items/5738_art.png items/5742.png items/5742_art.png items/5788.png items/5788_art.png
items/5808.png items/5808_art.png items/5811.png items/5811_art.png items/650047.png items/650047_art.png
items/800042.png items/800042_art.png
`.trim().split(/\s+/);
const allowed=new Set([
  ...itemPaths,
  ...iconIds.map(id=>'icons/'+id+'.png'),
  ...cardIds.map(id=>'cards/'+id+'.png'),
  ...spriteIds.map(id=>'sprites/'+id+'.png')
]);
// Generated only for byte-identical PNGs of the same family.
const equivalent=[["items/1104.png","items/1105.png"],["items/1104_art.png","items/1105_art.png"],["items/1107.png","items/1108.png"],["items/1107_art.png","items/1108_art.png"],["items/1126.png","items/1127.png"],["items/1126_art.png","items/1127_art.png"],["items/1168.png","items/1171.png"],["items/1168_art.png","items/1171_art.png"],["items/1201.png","items/1202.png"],["items/1201_art.png","items/1202_art.png"],["items/1207.png","items/1208.png"],["items/1207_art.png","items/1208_art.png"],["items/1216.png","items/1217.png"],["items/1216_art.png","items/1217_art.png"],["items/1219.png","items/1220.png"],["items/1219_art.png","items/1220_art.png"],["items/1252.png","items/1253.png"],["items/1252_art.png","items/1253_art.png"],["items/1263.png","items/1274.png"],["items/1263_art.png","items/1274_art.png"],["items/1271.png","items/1279.png","items/1280.png"],["items/1271_art.png","items/1279_art.png","items/1280_art.png"],["items/1273.png","items/1281.png"],["items/1273_art.png","items/1281_art.png"],["items/13005.png","items/13026.png"],["items/13005_art.png","items/1308_art.png"],["items/1301.png","items/1302.png"],["items/1301_art.png","items/1302_art.png"],["items/1303.png","items/1319.png"],["items/1303_art.png","items/1319_art.png"],["items/1304.png","items/1309.png"],["items/1305.png","items/1310.png"],["items/1305_art.png","items/1310_art.png"],["items/13100.png","items/13108.png","items/13112.png"],["items/13100_art.png","items/13108_art.png","items/13112_art.png"],["items/13102.png","items/13103.png","items/13113.png"],["items/13102_art.png","items/13103_art.png","items/13113_art.png"],["items/13106.png","items/13110.png"],["items/13106_art.png","items/13110_art.png"],["items/13107.png","items/13109.png"],["items/13107_art.png","items/13109_art.png"],["items/13154.png","items/13181.png"],["items/13154_art.png","items/13181_art.png"],["items/13155.png","items/13178.png"],["items/13155_art.png","items/13178_art.png"],["items/13163.png","items/13164.png","items/13176.png"],["items/13163_art.png","items/13164_art.png","items/13176_art.png"],["items/13165.png","items/13166.png"],["items/13165_art.png","items/13166_art.png"],["items/13168.png","items/13169.png"],["items/13168_art.png","items/13169_art.png"],["items/13170.png","items/13175.png"],["items/13170_art.png","items/13175_art.png"],["items/13173.png","items/13186.png"],["items/13173_art.png","items/13186_art.png"],["items/13302.png","items/13305.png","items/13306.png","items/13309.png","items/13311.png"],["items/13302_art.png","items/13305_art.png","items/13306_art.png","items/13309_art.png","items/13311_art.png"],["items/13304.png","items/13307.png","items/13310.png","items/13312.png","items/13317.png"],["items/13304_art.png","items/13307_art.png","items/13310_art.png","items/13312_art.png","items/13317_art.png"],["items/1357.png","items/1358.png"],["items/1357_art.png","items/1358_art.png"],["items/1401.png","items/1402.png"],["items/1401_art.png","items/1402_art.png"],["items/1407.png","items/1408.png"],["items/1411.png","items/1475.png"],["items/1425.png","items/1426.png"],["items/1425_art.png","items/1426_art.png"],["items/1472.png","items/1616.png"],["items/1473.png","items/2002.png"],["items/1473_art.png","items/2002_art.png"],["items/1501.png","items/1502.png"],["items/1501_art.png","items/1502_art.png"],["items/1504.png","items/1505.png"],["items/1504_art.png","items/1505_art.png"],["items/15068.png","items/2358.png"],["items/1522.png","items/1532.png"],["items/1522_art.png","items/1532_art.png"],["items/1531.png","items/1534.png"],["items/1531_art.png","items/1534_art.png"],["items/1551.png","items/1559.png","items/1574.png","items/1575.png","items/1578.png"],["items/1551_art.png","items/1574_art.png","items/1575_art.png","items/1578_art.png"],["items/1552.png","items/1576.png"],["items/1552_art.png","items/1576_art.png"],["items/1554.png","items/1569.png"],["items/1554_art.png","items/1569_art.png"],["items/1556.png","items/1571.png"],["items/1556_art.png","items/1571_art.png"],["items/1564.png","items/1580.png"],["items/1564_art.png","items/1580_art.png"],["items/1565.png","items/1579.png"],["items/1565_art.png","items/1579_art.png"],["items/1601.png","items/1602.png"],["items/1601_art.png","items/1602_art.png"],["items/1615.png","items/1636.png"],["items/1615_art.png","items/1636_art.png"],["items/1621.png","items/1640.png"],["items/1621_art.png","items/1640_art.png"],["items/1701.png","items/1702.png"],["items/1701_art.png","items/1702_art.png"],["items/1719.png","items/1744.png"],["items/1719_art.png","items/1744_art.png"],["items/1720.png","items/1729.png"],["items/1720_art.png","items/1729_art.png"],["items/1805.png","items/1806.png"],["items/1805_art.png","items/1806_art.png"],["items/1807.png","items/1808.png","items/1823.png","items/1824.png","items/1827.png","items/1829.png","items/1834.png"],["items/1807_art.png","items/1808_art.png","items/1823_art.png","items/1824_art.png","items/1827_art.png","items/1829_art.png","items/1834_art.png"],["items/1810.png","items/1826.png","items/1832.png"],["items/1810_art.png","items/1826_art.png","items/1832_art.png"],["items/1814.png","items/1816.png"],["items/1814_art.png","items/1816_art.png"],["items/1817.png","items/1828.png"],["items/1817_art.png","items/1828_art.png"],["items/18776.png","items/5125.png"],["items/18776_art.png","items/5125_art.png"],["items/1908.png","items/1923.png","items/1924.png"],["items/1908_art.png","items/1923_art.png","items/1924_art.png"],["items/1919.png","items/1927.png"],["items/1919_art.png","items/1927_art.png"],["items/1920.png","items/1928.png"],["items/1920_art.png","items/1928_art.png"],["items/1925.png","items/1931.png"],["items/1925_art.png","items/1931_art.png"],["items/1956.png","items/1957.png"],["items/1956_art.png","items/1957_art.png"],["items/1961.png","items/1971.png"],["items/1962.png","items/1977.png","items/1978.png","items/1981.png"],["items/1962_art.png","items/1977_art.png","items/1978_art.png","items/1981_art.png"],["items/1970.png","items/1976.png"],["items/1970_art.png","items/1976_art.png"],["items/2000.png","items/2003.png"],["items/2000_art.png","items/2003_art.png"],["items/20710.png","items/2521.png"],["items/20710_art.png","items/2521_art.png"],["items/2101.png","items/2102.png"],["items/2101_art.png","items/2102_art.png"],["items/2103.png","items/2104.png"],["items/2208.png","items/2209.png"],["items/2208_art.png","items/2209_art.png"],["items/2220.png","items/2221.png"],["items/2220_art.png","items/2221_art.png"],["items/2236.png","items/5136.png"],["items/2236_art.png","items/5136_art.png"],["items/2301.png","items/2302.png"],["items/2301_art.png","items/2302_art.png"],["items/2303.png","items/2304.png"],["items/2303_art.png","items/2304_art.png"],["items/2305.png","items/2306.png"],["items/2305_art.png","items/2306_art.png"],["items/2307.png","items/2308.png"],["items/2307_art.png","items/2308_art.png"],["items/2335.png","items/2336.png"],["items/2335_art.png","items/2336_art.png"],["items/2405.png","items/2406.png"],["items/2405_art.png","items/2406_art.png"],["items/2503.png","items/2504.png"],["items/2503_art.png","items/2504_art.png"],["items/2636.png","items/2675.png"],["items/2636_art.png","items/2675_art.png"],["items/2637.png","items/2683.png"],["items/2637_art.png","items/2683_art.png"],["items/2677.png","items/2680.png"],["items/2677_art.png","items/2680_art.png"],["items/5053.png","items/5166.png"],["items/5053_art.png","items/5166_art.png"],["items/5152.png","items/5271.png"],["items/5152_art.png","items/5271_art.png"],["icons/ab_judex.png","icons/wl_reading_sb.png"],["icons/ac_chargearrow.png","icons/ma_chargearrow.png"],["icons/ac_double.png","icons/ma_double.png"],["icons/ac_shower.png","icons/ma_shower.png"],["icons/al_blessing.png","icons/mer_blessing.png"],["icons/al_decagi.png","icons/mer_decagi.png"],["icons/al_heal.png","icons/st_stealbackpack.png"],["icons/al_incagi.png","icons/mer_incagi.png"],["icons/am_acidterror.png","icons/rk_refresh.png"],["icons/am_axemastery.png","icons/rk_giantgrowth.png"],["icons/am_berserkpitcher.png","icons/rk_stonehardskin.png"],["icons/am_bioethics.png","icons/rk_vitalityactivation.png"],["icons/am_biotechnology.png","icons/rk_stormblast.png"],["icons/am_callhomun.png","icons/rk_fightingspirit.png"],["icons/am_cannibalize.png","icons/rk_abundance.png"],["icons/am_cp_shield.png","icons/rk_crushstrike.png"],["icons/as_poisonreact.png","icons/as_refpoison.png"],["icons/as_poisonzone.png","icons/as_venomdust.png"],["icons/asc_edp.png","icons/asc_enchantpoison.png"],["icons/at_aero_crash.png","icons/at_aero_sync.png"],["icons/at_six_sense.png","icons/at_sixth_sense.png"],["icons/ba_frostjoke.png","icons/ba_frostjoker.png"],["icons/ba_poembragi.png","icons/ba_poembragi2.png"],["icons/cg_longingfreedom.png","icons/cg_specialsinger.png"],["icons/cr_autoguard.png","icons/ml_autoguard.png"],["icons/cr_defender.png","icons/ml_defender.png"],["icons/cr_reflectshield.png","icons/ms_reflectshield.png"],["icons/dc_fortunekiss.png","icons/dc_fortunekiss2.png"],["icons/gc_weaponblocking.png","icons/mer_invincibleoff2.png"],["icons/ht_blitzbeat.png","icons/ht_blizbeat.png"],["icons/ht_landmine.png","icons/ma_landmine.png"],["icons/ht_poisonslow.png","icons/pr_slowpoison.png"],["icons/ht_sandman.png","icons/ma_sandman.png"],["icons/ht_skidtrap.png","icons/ma_skidtrap.png"],["icons/kn_bowlingbash.png","icons/ms_bowlingbash.png"],["icons/kn_twohandquicken.png","icons/mer_quicken.png"],["icons/lk_berserk.png","icons/ms_berserk.png"],["icons/lk_parrying.png","icons/ms_parrying.png"],["icons/lmn_bo_hall.png","icons/lmn_mt_mace.png"],["icons/lmn_bo_sword.png","icons/lmn_dk_sword.png","icons/lmn_ig_sword.png"],["icons/ma_sharpshooting.png","icons/sn_sharpshooting.png"],["icons/sm_autoberserk.png","icons/mer_autoberserk.png"],["icons/mer_estimation.png","icons/wz_estimation.png"],["icons/mer_kyrie.png","icons/pr_kyrie.png"],["icons/mer_lexdivina.png","icons/pr_lexdivina.png"],["icons/mer_magnificat.png","icons/pr_magnificat.png"],["icons/sm_provoke.png","icons/mer_provoke.png"],["icons/mer_sight.png","icons/sn_sight.png"],["icons/mh_sonic_claw.png","icons/mh_sonic_craw.png"],["icons/mo_balkyoung.png","icons/wl_chainlightning_atk.png"],["icons/mo_callspirits.png","icons/wl_tetravortex_fire.png"],["icons/mo_chaincombo.png","icons/wl_tetravortex_water.png"],["icons/mo_combofinish.png","icons/wl_tetravortex_wind.png"],["icons/mo_dodge.png","icons/wl_tetravortex_ground.png"],["icons/mo_investigate.png","icons/wl_summon_atk_fire.png"],["icons/mo_ironhand.png","icons/wl_summon_atk_wind.png"],["icons/mo_kitranslation.png","icons/wl_summon_atk_water.png"],["icons/mo_spiritsrecovery.png","icons/wl_summon_atk_ground.png"],["icons/sm_bash.png","icons/ms_bash.png"],["icons/sm_magnum.png","icons/ms_magnum.png"],["icons/nc_trainigaxe.png","icons/nc_trainingaxe.png"],["icons/ra_electricshocker.png","icons/ra_erectricshork.png"],["icons/rk_deathbound.png","icons/wl_freeze_sp.png"],["icons/sa_elementfire.png","icons/sa_elementground.png","icons/sa_elementwater.png","icons/sa_elementwind.png"],["icons/ske_rising_moon.png","icons/ske_rsing_moon.png"],["icons/wl_earthstrain.png","icons/wl_eathstrain.png"],["icons/wl_recognizedspell.png","icons/wl_recognizespell.png"],["icons/wl_spellfrozen.png","icons/wl_stasis.png"],["icons/wz_heaven.png","icons/wz_heavendrive.png"],["icons/wz_jupitel.png","icons/wz_yupitel.png"],["icons/wz_lord.png","icons/wz_vermilion.png"],["icons/wz_meteor.png","icons/wz_meteorstorm.png"],["sprites/alicel.png","sprites/alicel_prototype.png"],["sprites/aliot.png","sprites/aliot_guardian.png"],["sprites/aliza.png","sprites/aliza_head_maid.png"],["sprites/ancient_mummy.png","sprites/c5_ancient_mummy.png"],["sprites/ant_egg.png","sprites/ant_egg_nest.png"],["sprites/assaulter.png","sprites/assaulter_captain.png"],["sprites/buwaya.png","sprites/buwaya_fake.png"],["sprites/c5_isis.png","sprites/isis.png"],["sprites/c5_matyr.png","sprites/matyr.png"],["sprites/c5_mimic.png","sprites/mimic.png"],["sprites/c5_minorous.png","sprites/minorous.png"],["sprites/c5_mummy.png","sprites/mummy.png"],["sprites/c5_verit.png","sprites/mutant_verit.png","sprites/verit.png"],["sprites/dark_lord.png","sprites/sealed_dark_lord.png"],["sprites/deniro.png","sprites/soldier_ant_captain.png"],["sprites/desert_wolf.png","sprites/desert_wolf_alpha.png"],["sprites/engkanto.png","sprites/engkanto_elder.png"],["sprites/evil_nymph.png","sprites/evil_nymph_queen.png"],["sprites/evil_snake_lord.png","sprites/evil_snake_lord_b1.png"],["sprites/frilldora.png","sprites/frilldora_king.png"],["sprites/golem.png","sprites/golem_king.png"],["sprites/ifrit.png","sprites/sealed_ifrit.png"],["sprites/incubus.png","sprites/incubus_duke.png"],["sprites/lava_golem.png","sprites/lava_golem_king.png"],["sprites/lude.png","sprites/raid_soul_lamp.png"],["sprites/manananggal.png","sprites/manananggal_queen.png"],["sprites/mangkukulam.png","sprites/mangkukulam_elder.png"],["sprites/mao_guai.png","sprites/mao_guai_lord.png"],["sprites/md_octopus_leg.png","sprites/raid_tentacle.png"],["sprites/medusa.png","sprites/medusa_queen.png"],["sprites/megalith.png","sprites/raid_fly_nest.png"],["sprites/necromancer.png","sprites/raid_apostle.png"],["sprites/sandman.png","sprites/sandman_colossus.png"],["sprites/satan_morocc.png","sprites/wounded_morocc.png"],["sprites/succubus.png","sprites/succubus_duchess.png"],["sprites/tarou.png","sprites/tarou_bite.png","sprites/tarou_burrow.png","sprites/tarou_plague.png"],["sprites/tikbalang.png","sprites/tikbalang_king.png"],["sprites/wakwak.png","sprites/wakwak_giant.png","sprites/wakwak_giant_e.png"]];
const canonical=new Map(),variants=new Map();
for(const [first,...others] of equivalent){
  variants.set(first,others);
  for(const path of others)canonical.set(path,first);
}
const imageKey=path=>canonical.get(path)||path;
const root=new URL('./_art/'+version+'/',self.registration.scope).href;
const prefix='hans-pictures:'+self.registration.scope+':';
const cacheName=prefix+version;
const remote='https://ro.hans-webgametw.com/assets/';
const pending=new Map();
const orderKey=root+'.recent';
let writes=Promise.resolve(),index,generation=0,clearing;

// Opaque images can be charged much more than their file size. Leave headroom
// for other data and don't evict existing entries just because free space fell.
async function capacity(){
  try{
    const {quota,usage}=await self.navigator.storage.estimate();
    if(Number.isFinite(quota)&&Number.isFinite(usage)){
      return Math.min(allowed.size,Math.floor(Math.max(0,quota-usage)/(32*1024*1024)));
    }
  }catch{ /* Not available in all browsers. */ }
  return 128;
}
function imagePaths(keys){
  return keys.map(key=>key.url||key).filter(url=>url.startsWith(root))
    .map(url=>url.slice(root.length)).filter(path=>allowed.has(path));
}
async function readOrder(cache){
  try{
    const order=await (await cache.match(orderKey))?.json();
    if(Array.isArray(order))return order;
  }catch{ /* The real image entries are authoritative. */ }
  return [];
}
const caps=[0,64,128,256,512,1024,2048];
async function readCap(cache){
  try{
    const n=await (await cache.match(root+'.cap'))?.json();
    if(caps.includes(n))return n;
  }catch{}
  return 0;
}
function inventory(cache){
  if(!index)index=Promise.all([capacity(),cache.keys(),readOrder(cache),readCap(cache)]).then(([limit,keys,order,cap])=>{
    // Also accept images saved by the previous worker, without a recency list.
    const recent=new Set(imagePaths(keys));
    for(const path of order)if(recent.delete(path))recent.add(path);
    const auto=limit?Math.max(limit,recent.size):0;
    return {recent,auto,cap,limit:cap?Math.min(cap,auto):auto};
  }).catch(error=>{index=null;throw error});
  return index;
}
function mutate(action){
  const task=writes.then(action);
  writes=task.catch(()=>{});
  return task;
}
// Coalesce a burst of thumbnails into one small metadata write. Only
// waitUntil waits for this, never respondWith or the next cache lookup.
function persistOrder(cache,state,epoch){
  if(!state.flush){
    state.flush=new Promise(resolve=>setTimeout(resolve,300)).then(()=>mutate(async()=>{
      state.flush=null;
      if(epoch!==generation||!state.limit)return;
      await cache.put(orderKey,new Response(JSON.stringify([...state.recent])));
    }));
  }
  return state.flush;
}
const group=path=>path.slice(0,path.indexOf('/'));
// Each active family can keep a quarter of the space. Unused slots can be
// borrowed by any family, so a large talent tree cannot flush the whole atlas.
function victim(recent,limit){
  const counts=new Map();
  for(const path of recent){
    const key=group(path);
    counts.set(key,(counts.get(key)||0)+1);
  }
  for(const path of recent)if(counts.get(group(path))>Math.floor(limit/4))return path;
}
function remember(cache,path,copy,epoch){
  return mutate(async()=>{
    if(epoch!==generation)return;
    const state=await inventory(cache);
    const {recent,limit}=state;
    if(!limit)return;
    if(copy){
      try{
        // Keep the old image if this write fails, especially on quota errors.
        await cache.put(root+path,copy);
      }catch(error){
        if(error?.name==='QuotaExceededError')state.auto=state.limit=0;
        return;
      }
    }else if(!recent.has(path))return;
    recent.delete(path);
    recent.add(path);
    while(recent.size>limit){
      const oldest=victim(recent,limit);
      await cache.delete(root+oldest);
      recent.delete(oldest);
    }
    return state;
  }).then(state=>state&&persistOrder(cache,state,epoch)).catch(()=>{});
}
async function load(path,epoch){
  if(clearing)await clearing;
  let cache;
  try{
    cache=await caches.open(cacheName);
    const hit=await cache.match(root+path);
    if(hit)return {image:hit,saved:remember(cache,path,null,epoch)};
    // Offline upgrades can reuse an older copy stored under another item ID.
    const {recent}=await inventory(cache);
    if(variants.has(path)){
      for(const alias of variants.get(path))if(recent.has(alias)){
        const old=await cache.match(root+alias);
        if(old)return {image:old,saved:remember(cache,alias,null,epoch)};
      }
    }
  }catch{cache=null}
  const image=await fetch(remote+path,{
    method:'GET',mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'follow'
  });
  if(image.type!=='opaque'&&!image.ok)throw Error('Image unavailable');
  if(!cache)return {image};
  return {image,saved:remember(cache,path,image.clone(),epoch)};
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>{
  event.waitUntil(Promise.all([
    self.clients.claim(),
    mutate(async()=>{
      for(const key of await caches.keys()){
        if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
      }
    }).catch(()=>{})
  ]));
});
// Keep project pages network-first. A completed, explicitly downloaded edition
// is the only fallback. Neither queries nor personal data become cache keys.
const offlinePrefix='hans-offline:'+self.registration.scope+':';
function offlineKey(r){
  if(r.method!=='GET'||r.cache==='no-store'||!r.url.startsWith(self.registration.scope))return;
  // A navigation can expose its hash to the worker even though the network
  // never sees it. Deep links use the same local page as a plain visit.
  const local=r.url.slice(self.registration.scope.length).split(/[?#]/,1)[0]||'index.html';
  if(!/^(?:(?:index|atlas|boss|sets|skills|equipment|myths|updates)\.html|[a-z-]+\.(?:css|js)|favicon\.svg|touch-icon\.png|manifest\.webmanifest|editions\.json|art\/(?:relics\.png|valley(?:-\d+\.webp|\.png)))$/.test(local))return;
  return self.registration.scope+local;
}
async function viewResponse(request,key){
  try{return await fetch(request)}
  catch(error){
    const current=await caches.match(self.registration.scope+'offline.json',{cacheName:offlinePrefix+'active'});
    if(current){
      const {id}=await current.json();
      const copy=await caches.match(key,{cacheName:offlinePrefix+id});
      if(copy)return copy;
    }
    throw error;
  }
}
self.addEventListener('fetch',event=>{
  const r=event.request;
  const key=offlineKey(r);
  if(key){event.respondWith(viewResponse(r,key));return}
  if(r.method!=='GET'||r.mode!=='no-cors'||r.destination!=='image'||!r.url.startsWith(root))return;
  const path=r.url.slice(root.length);
  if(!allowed.has(path))return;
  const {result,done}=requestArt(path);
  event.respondWith(result.then(r=>r.image.clone()).catch(()=>Response.error()));
  event.waitUntil(done);
});
function requestArt(path){
  path=imageKey(path);
  if(!pending.has(path)){
    const result=load(path,generation);
    const done=result.then(r=>r.saved,()=>{}).finally(()=>{
      if(pending.get(path)?.result===result)pending.delete(path);
    });
    pending.set(path,{result,done});
  }
  return pending.get(path);
}
async function planPictures(cap){
  const cache=await caches.open(cacheName),state=await inventory(cache);
  if(caps.includes(cap)){
    await cache.put(root+'.cap',new Response(JSON.stringify(cap)));
    state.cap=cap;
    state.limit=cap?Math.min(cap,state.auto):state.auto;
    while(cap&&state.recent.size>cap){
      const path=victim(state.recent,cap);
      await cache.delete(root+path);state.recent.delete(path);
    }
  }
  return {limit:state.limit,cap:state.cap,size:state.recent.size};
}
// Explicit batches only. A bulk request may use free slots but never displace
// a previously visited family to make room for an entire atlas.
let batch;
async function downloadBatch(kind,offset){
  const epoch=generation;
  const paths=[...allowed].filter(path=>group(path)===kind&&!canonical.has(path));
  const saved=path=>state.recent.has(path)||variants.get(path)?.some(x=>state.recent.has(x));
  const state=await inventory(await caches.open(cacheName));
  let i=offset,failed=0;
  while(i<paths.length&&i<offset+20&&epoch===generation){
    const work=[];
    while(i<paths.length&&i<offset+20&&work.length<3){
      if(saved(paths[i])){i++;continue}
      if(state.recent.size+work.length>=state.limit)break;
      const path=paths[i++];
      work.push(requestArt(path).done.then(()=>{if(!saved(path))failed++}));
    }
    if(!work.length)break;
    await Promise.all(work);
  }
  return {offset:i,total:paths.length,failed,stopped:epoch!==generation||state.recent.size>=state.limit,
    saved:paths.filter(saved).length};
}
async function counts(){
  const cache=await caches.open(cacheName);
  const state=await inventory(cache);
  const result={cards:0,sprites:0,icons:0,items:0,limited:!state.limit};
  for(const path of state.recent)result[group(path)]++;
  return result;
}
function clearPictures(){
  // Do not let a pending network response or a delayed order write refill
  // the cache after a clear. Leave all other projects and page progress alone.
  generation++;
  pending.clear();
  clearing=mutate(async()=>{
    await caches.delete(cacheName);
    index=null;
  }).finally(()=>{clearing=null});
  return clearing.then(counts);
}
self.addEventListener('message',event=>{
  const {type,path}=event.data||{};
  if(type==='forget-image'&&allowed.has(path)){
    // An opaque response can only be validated by decoding it in <img>.
    const key=imageKey(path);
    pending.delete(key);
    event.waitUntil(mutate(async()=>{
      const cache=await caches.open(cacheName);
      for(const id of [key,...(variants.get(key)||[])]){
        await cache.delete(root+id);
        if(index)(await index).recent.delete(id);
      }
    }).catch(()=>{}));
    return;
  }
  const port=event.ports?.[0];
  if(!port||!event.source?.url?.startsWith(self.registration.scope))return;
  let task;
  if(type==='image-counts')task=mutate(counts);
  else if(type==='clear-images')task=clearPictures();
  else if(type==='picture-plan')task=mutate(()=>planPictures(event.data.cap));
  else if(type==='picture-batch'){
    const {kind,offset}=event.data;
    if(!['cards','sprites','items','icons'].includes(kind)||!Number.isSafeInteger(offset)||offset<0||offset>allowed.size)return;
    if(batch){port.postMessage({busy:true});return}
    task=batch=downloadBatch(kind,offset).finally(()=>{batch=null});
  }else return;
  event.waitUntil(task.then(value=>port.postMessage(value),()=>port.postMessage(null)));
});
