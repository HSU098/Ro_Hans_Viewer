'use strict';
// Image IDs come from world.json and skill-icons.json.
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
const allowed=new Set([
  ...iconIds.map(id=>'icons/'+id+'.png'),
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
