extends RefCounted
const T=preload("res://scripts/design_tokens.gd")
const Q=preload("res://scripts/choice_ui.gd")
var enabled=false
var canvas=Vector2(360,780)
var portrait=true
var touch=false
var last_size=Vector2i.ZERO
var draft_book=""
var draft_batch=10
var draft_goal=20
var draft_mode="spelling"
var start_pending=false
var orientation_paused=false
var m_collection_filter="all"
var m_collection_page=0
var m_selected_stage=0
# build() 在 _process 里跑，不在 _draw() 内，直接绘制会被引擎丢弃；几何与文案先落在这里，再由 draw_* 上屏。
var m_overview=[]
var m_overview_area=Rect2()
var m_collection_rows=[]
var m_memory={}
var m_map_page=0
var m_map_pages=1

# 读外壳写在 window 上的布尔标志。历史上用 str(eval(...))=="true" 比对，实测静默失配
# （竖屏判成横屏、横屏手机落到桌面版），这里改成按类型判定，并对拿不到的情况保留显式回退值。
static func _js_bool(name:String, fallback:bool) -> bool:
	if not OS.has_feature("web"): return fallback
	var raw=JavaScriptBridge.eval("window."+name,true)
	if typeof(raw)==TYPE_BOOL: return bool(raw)
	if typeof(raw)==TYPE_INT: return int(raw)!=0
	var text=str(raw).strip_edges()
	if text=="true": return true
	if text=="false": return false
	return fallback

static func phone_window(window) -> bool:
	var sz:Vector2i=window.size
	# 竖屏：竖屏视口下 stageMetrics 已按原生比例出画布，宽高比即可判定。
	if sz.x<float(sz.y)*1.2: return true
	if OS.has_feature("android") or OS.has_feature("ios"): return true
	if OS.get_cmdline_user_args().has("--mobile-qa"): return true
	# 横屏手机：stageMetrics 把画布 backing 高压在 720 以内，桌面端最小也有 675，
	# 故这里只按高度判并放宽宽度，避免 1.5 倍缩放的 1266 宽被判成桌面。
	if sz.y<620 and sz.x<1700: return true
	return _js_bool("WordToyMobile", false)

func sync(h) -> bool:
	var window=h.get_window();var sz:Vector2i=window.size
	var mobile_window=phone_window(window)
	if sz==last_size and mobile_window==enabled:return false
	last_size=sz;var previous=enabled
	enabled=mobile_window
	if enabled:
		# 竖屏方向：优先读外壳写入的原始视口方向；拿不到时回退窗口宽高比
		# （stageMetrics 在竖屏已按原生比例给画布，宽高比本身可信）。
		portrait = _js_bool("WordToyPortrait", sz.x<float(sz.y))
		canvas=Vector2(360,maxi(640,roundi(360.0*sz.y/maxi(1,sz.x)))) if portrait else Vector2(maxi(720,roundi(400.0*sz.x/maxi(1,sz.y))),400)
		window.content_scale_factor=1.0;window.content_scale_size=Vector2i(canvas)
	elif previous:
		window.content_scale_size=Vector2i(1920,1080);window.content_scale_factor=1.5
	if h.bridge and h.bridge.ready_to_play and not h.state().is_empty() and h.state().get("outcome")==null:
		if enabled and portrait and not h.data.get("paused",false):
			orientation_paused=true;h.bridge.request("pause",{"value":true})
		elif not portrait and orientation_paused:
			orientation_paused=false;h.bridge.request("pause",{"value":false})
	return enabled or previous

func button(h,label:String,rect:Rect2,fn:Callable,accent=false,disabled=false,id="") -> Button:
	var b=h.button(label,rect,fn,accent,disabled);b.add_theme_font_size_override("font_size",16)
	var primary=id in ["MobileStart","MobileRecruit","ChoiceNext","Submit","MobileResultNext"]
	var fill=T.GREEN if primary and not disabled else Color("263a2e") if accent else Color("18211d")
	var style=T.style(fill,T.GREEN if accent else Color("344239"))
	style.content_margin_left=6;style.content_margin_right=6
	b.add_theme_stylebox_override("normal",style)
	b.add_theme_color_override("font_color",T.INK if primary and not disabled else T.GREEN if accent else T.TEXT)
	b.add_theme_color_override("font_hover_color",T.INK if primary else T.TEXT)
	b.add_theme_stylebox_override("hover",T.style(Color("baffce") if primary else Color("304436"),T.GREEN))
	b.add_theme_stylebox_override("disabled",T.style(Color("17201c"),Color("2b3730")))
	if not id.is_empty():b.name=id
	return b

func label(h,value:String,rect:Rect2,px=16,color=T.TEXT) -> void:
	h.wrapped(value,Rect2(rect.position+Vector2(0,px),rect.size-Vector2(0,px)),px,color)

func battle_rects() -> Dictionary:
	var w=canvas.x;var ht=canvas.y
	if portrait:
		var scene=Rect2(16,62,w-32,minf(156,ht*0.19))
		var question=Rect2(16,scene.end.y+8,w-32,82)
		var rows=4 if ht>=740 else 2
		var start=question.end.y+8
		var height=minf(68,floor((ht-166-start-(rows-1)*8)/rows)) if rows==4 else floor((ht-166-start-8)/2)
		var options=[]
		for i in 4:options.append(Rect2(16 if rows==4 else 16+(i%2)*(w-24)/2,start+(i if rows==4 else i/2)*(height+8),w-32 if rows==4 else (w-40)/2,height))
		return {"scene":scene,"question":question,"options":options,"skills":Rect2(16,ht-156,w-32,44),"next":Rect2(16,ht-104,w-32,44),"caption":Rect2(16,ht-52,w-32,44)}
	var left=floor(w*0.42)
	var scene=Rect2(16,54,w-32,154)
	var question=Rect2(16,220,left-24,88)
	var options=[]
	var option_width=(w-left-32)/2
	for i in 4:options.append(Rect2(left+8+(i%2)*(option_width+8),220+(i/2)*62,option_width,54))
	return {"scene":scene,"question":question,"options":options,"skills":Rect2(16,318,left-24,46),"next":Rect2(w-164,348,148,40),"caption":Rect2(16,370,w-200,26)}

func build(h) -> void:
	h.clear_ui()
	if portrait:return
	if not h.bridge or not h.bridge.ready_to_play:return
	var w=canvas.x;var ht=canvas.y
	if h.page in ["battle","result"]:
		button(h,"返回计划",Rect2(16,7,84,36),func():h.go("books"),false,false,"MobilePlan")
	else:
		for i in 3:
			var target=["books","spirits","progression"][i]
			var selected=h.page==target or (i==0 and h.page in ["home","modes","map"])
			var b=button(h,["学习","干员","成长"][i],Rect2(194+i*64,7,60,36),func():h.go(target),selected,false,"MobileNav_"+target)
			var normal=T.style(Color.TRANSPARENT,T.GREEN if selected else Color.TRANSPARENT)
			normal.set_border_width_all(0);normal.border_width_bottom=2;b.add_theme_stylebox_override("normal",normal)
	button(h,"仓库",Rect2(386,7,56,36),func():m_collection_page=0;h.go("collection"),h.page=="collection",false,"MobileNavCollection")
	button(h,"航路",Rect2(448,7,56,36),func():h.go("map"),h.page=="map",false,"MobileNavMap")
	button(h,"声音",Rect2(w-72,7,56,36),func():h.go("sound"),false,false,"MobileSound")
	match h.page:
		"battle":build_battle(h)
		"result":
			button(h,"返回学习计划",Rect2(24,ht-62,(w-60)/2,44),func():h.go("books"),false,false,"MobileResultBack")
			button(h,"再练本轮薄弱词" if h.data.get("learningMission") is Dictionary and h.data.learningMission.needsReview>0 else "继续今日计划",Rect2(36+(w-60)/2,ht-62,(w-60)/2,44),func():h.bridge.request("retry_study") if h.data.get("learningMission") is Dictionary and h.data.learningMission.needsReview>0 else h.go("books"),true,false,"MobileResultNext")
		"passage":
			label(h,"短文关用已学词现场生成三段式短文，建议在桌面横屏使用。",Rect2(16,110,w-32,80),15,T.MUTED)
			button(h,"返回学习",Rect2(16,206,140,44),func():h.go("books"),true,false,"MobilePassageBack")
		"spirits":build_operators(h)
		"progression","arsenal","supplies":build_growth(h)
		"sound","voices":
			var calm_on=bool(h.data.get("study",{}).get("settings",{}).get("calm",false))
			var controls=[["游戏音效",h.battle_audio.effects_enabled,func():h.battle_audio.toggle_effects();h.rebuild()],["单词读音",h.battle_audio.words_enabled,func():h.battle_audio.toggle_words();h.rebuild()],["总监语音",h.mentor_voice.enabled,func():h.mentor_voice.toggle();h.rebuild()],["减少动效",h.slow_motion,func():h.slow_motion=not h.slow_motion;h.rebuild()],["低压模式（学习不计时）",calm_on,func():h.bridge.request("study_settings",{"calm":not calm_on});h.rebuild()]]
			for i in controls.size():button(h,controls[i][0]+("：开" if controls[i][1] else "：关"),Rect2(16 if portrait else 16+(i%2)*w/2,100+(i if portrait else i/2)*60,w-32 if portrait else w/2-24,48),controls[i][2],controls[i][1])
		"map":build_map(h)
		"memory":build_memory(h)
		"collection":build_collection(h)
		_ :build_plan(h)

func plan_area() -> Rect2:
	return Rect2(floor(canvas.x*0.36),58,canvas.x-floor(canvas.x*0.36)-24,320)

# P0 画像概览镜像：数据全部来自桥接 study.summary，只读不反控出题。
func build_overview(h, area: Rect2) -> void:
	var study: Dictionary = h.data.get("study", {})
	if study.is_empty(): return
	var prof: Dictionary = study.get("profile", {})
	var counts: Dictionary = study.get("stages", {}).get("counts", {})
	var dims: Dictionary = prof.get("dims", {})
	var lis: Dictionary = study.get("listen", {})
	var rev: Dictionary = study.get("reverify", {})
	var pace: Dictionary = study.get("pace", {})
	var weak_labels: Array = []
	for p in study.get("pillar", []):
		if int(p.get("weak", 0)) > 0 or int(p.get("err", 0)) > 0: weak_labels.append(str(p.get("label", "")))
	m_overview_area=area
	var db = int(dims.get("breadth", {}).get("score", 0))
	var dl = int(dims.get("listen", {}).get("score", 0))
	var dr = int(dims.get("recall", {}).get("score", 0))
	var ds = int(dims.get("structure", {}).get("score", 0))
	var weak = "、".join(weak_labels) if not weak_labels.is_empty() else "无"
	var line1 = "水平 · %s    陌生 %d · 辨认 %d · 回忆 %d · 产出 %d" % [
		str(prof.get("levelLabel", "")), int(counts.get("novice", 0)), int(counts.get("recognize", 0)),
		int(counts.get("recall", 0)), int(counts.get("produce", 0))]
	var line2 = "词汇 %d · 听力 %d · 回忆 %d · 结构 %d    薄弱桩：%s" % [db, dl, dr, ds, weak]
	var line3 = "听力 %d%% · 补回 %d · 未决 %d" % [
		int(lis.get("accuracy", 0)), int(rev.get("reverified", 0)), int(rev.get("unresolved", 0))]
	var reasons: Array = pace.get("reasons", [])
	if not reasons.is_empty(): line3 += "    建议：" + "；".join(reasons)
	# build 阶段不在 _draw() 内，绘制会被引擎丢弃；这里只备好文案，交给 draw_overview 上屏。
	m_overview_area=area;m_overview=[line1,line2,line3]

func draw_overview(h) -> void:
	if m_overview.is_empty():return
	var area=m_overview_area
	h.panel(area, T.SURFACE)
	h.text_at(str(m_overview[0]), area.position.x+12, area.position.y+20, 12, T.GREEN)
	h.text_at(str(m_overview[1]), area.position.x+12, area.position.y+38, 11, T.MUTED)
	h.text_at(str(m_overview[2]), area.position.x+12, area.position.y+55, 11, T.MUTED, area.size.x-24)

func book_rect(index:int) -> Rect2:
	var r=plan_area();var width=(r.size.x-16)/3
	return Rect2(r.position.x+index*(width+8),130,width,82)

func build_plan(h) -> void:
	var w=canvas.x;var ht=canvas.y
	if draft_book.is_empty():
		draft_book=h.data.bookSettings.selected;draft_batch=int(h.data.study.settings.batch);draft_goal=int(h.data.study.settings.goal)
		draft_mode=h.data.study.settings.get("answerMode","spelling")
	var r=plan_area();var x=r.position.x;var area=r.size.x
	build_overview(h, Rect2(x,58,area,66))
	for i in 3:
		var id=["cet4","cet6","ky"][i]
		var card=button(h,"",book_rect(i),func():draft_book=id;h.rebuild(),draft_book==id,start_pending,"MobileBook_"+id)
		card.add_theme_stylebox_override("normal",T.style(Color.TRANSPARENT,T.GREEN if draft_book==id else T.EDGE))
		card.add_theme_stylebox_override("hover",T.style(Color(T.GREEN,0.05),T.GREEN))
	# 训练方式：13 个模式单排必然溢出（720 宽画布下单格仅 31px，4 字标签都被截断、末位直接出界），
	# 折成 7 + 6 两行，格宽按 7 格等分，长标签降字号保住不截断。
	var mode_short=["拼写","选词义","选单词","听音选义","听音选图","选画面","判流向","归框架","还原","句型","填空","排序","改错"]
	var mrows=[7,6]
	var mgap=6
	var mcell=(area-mgap*(mrows[0]-1))/mrows[0]
	var mi=0
	for row_i in mrows.size():
		var count=int(mrows[row_i])
		for i in count:
			if mi>=Q.MODES.size():break
			var mode=Q.MODES[mi]
			var mb=button(h,mode_short[mi],Rect2(x+i*(mcell+mgap),228+row_i*36,mcell,32),func():draft_mode=mode;h.rebuild(),draft_mode==mode,start_pending,"AnswerMode_"+mode)
			mb.add_theme_font_size_override("font_size",13 if mode_short[mi].length()<=3 else 11)
			mi+=1
	var half=(area-24)/2
	# 每轮词数：5/10/15 一组，同一比例 ×10 得到 50/100/150。
	var bboost=draft_batch>15
	var bgw=(half-18)/4
	for i in 3:
		var base=[5,10,15][i]
		var value=base*10 if bboost else base
		button(h,str(value),Rect2(x+i*(bgw+6),313,bgw,38),func():draft_batch=base*10 if bboost else base;h.rebuild(),draft_batch==value,start_pending,"MobileBatch_%d" % value)
	button(h,"÷10" if bboost else "×10",Rect2(x+3*(bgw+6),313,bgw,38),func():draft_batch=int(ceil(draft_batch/10.0)) if bboost else mini(draft_batch*10,150);h.rebuild(),bboost,start_pending,"MobileBatchBoost")
	# 每日目标：5/10/20/30 为一组，按同一比例 ×10 得到 50/100/200/300（封顶 300）。
	var boost=draft_goal>30
	var gap=5
	var gw=(half-24-gap*4)/5
	var tiers=[5,10,20,30]
	for i in 4:
		var base=tiers[i]
		var value=mini(base*10,300) if boost else base
		button(h,str(value),Rect2(x+half+24+i*(gw+gap),313,gw,38),func():draft_goal=mini(base*10,300) if boost else base;h.rebuild(),draft_goal==value,start_pending,"MobileGoal_%d" % value)
	button(h,"÷10" if boost else "×10",Rect2(x+half+24+4*(gw+gap),313,gw,38),func():
		draft_goal=int(ceil(draft_goal/10.0)) if boost else mini(draft_goal*10,300)
		h.rebuild(),boost,start_pending,"MobileGoalBoost")
	var active=not h.state().is_empty() and h.state().get("outcome")==null
	button(h,"正在准备行动…" if start_pending else "继续当前行动" if active else "保存计划并开始",Rect2(x,355,area,44),func():
		if active:h.ActionFlow.run(h)
		else:
			if start_pending:return
			start_pending=true;h.error_text=""
			h.bridge.request("mobile_plan_start",{"id":draft_book,"batch":draft_batch,"goal":draft_goal,"answerMode":draft_mode})
			h.rebuild.call_deferred()
		,true,start_pending,"MobileStart")
	if not h.error_text.is_empty():
		var message=Label.new()
		message.text=h.error_text;message.position=Vector2(x,300);message.size=Vector2(area,48)
		message.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART;message.mouse_filter=Control.MOUSE_FILTER_IGNORE
		message.add_theme_font_override("font",h.font);message.add_theme_font_size_override("font_size",13)
		message.add_theme_color_override("font_color",T.RED);message.add_theme_stylebox_override("normal",T.style(T.INK,T.RED))
		h.ui.add_child(message)

func build_battle(h) -> void:
	var r=battle_rects();var s:Dictionary=h.state()
	button(h,"继续" if h.data.paused else "暂停",Rect2(canvas.x-72,7,56,36),func():h.bridge.request("pause",{"value":not h.data.paused}),false,false,"MobilePause")
	var sound=h.ui.get_node_or_null("MobileSound")
	if sound:h.ui.remove_child(sound);sound.queue_free()
	if Q.active(h):
		for i in 4:
			var option=Q.option(h,h.data.choice.options[i],i,r.options[i],17)
			option.tooltip_text="";option.focus_mode=Control.FOCUS_NONE
		if h.data.choice.mode in ["listen_meaning","listen_picture","listen_gloss"] and not h.data.choice.answered:
			button(h,"▶ 重听发音",Rect2(r.next.position.x-140,r.next.position.y,132,r.next.size.y),func():h.battle_audio.enqueue_word({"id":h.data.choice.token,"word":str(h.data.choice.get("speak",""))}),false,h.data.paused,"MobileListenReplay")
		button(h,"下一题" if h.data.choice.answered else "请选择一个答案",r.next,func():h.bridge.request("choice_next",{"token":h.data.choice.token}),true,not h.data.choice.answered or h.data.paused,"ChoiceNext")
		if h.data.choice.answered and bool(h.data.get("ai",{}).get("configured",false)):
			button(h,"AI 讲解" if str(h.data.get("ai",{}).get("state",""))!="done" else "收起讲解",Rect2(r.next.position.x-140,r.next.position.y,132,r.next.size.y),func():
				if str(h.data.get("ai",{}).get("state",""))=="done":h.bridge.request("ai_clear")
				else:h.ai_ask(str(h.data.lastAnswer.word),str(h.data.lastAnswer.meaning))
				,false,h.data.paused,"MobileAiExplain")
	else:
		var rect:Rect2=r.options[0]
		var new_field=not is_instance_valid(h.field)
		if new_field:h.field=LineEdit.new()
		h.field.keep_editing_on_text_submit=true
		h.field.position=rect.position+Vector2(0,4);h.field.size=Vector2(canvas.x-rect.position.x-16,58)
		h.field.add_theme_font_size_override("font_size",22);h.field.placeholder_text="输入英文 · 回车提交"
		h.field.add_theme_stylebox_override("normal",T.style(T.DEEP,T.EDGE))
		h.field.add_theme_stylebox_override("focus",T.style(T.DEEP,T.GREEN,2))
		if new_field:h.field.text=h.battle_draft
		h.field.add_theme_font_override("font",h.font)
		h.field.editable=not h.data.paused
		if new_field:
			h.field.text_submitted.connect(func(_v):h.submit());h.ui.add_child(h.field)
			h.resume_word_input()
		button(h,"提交单词",r.next,func():h.submit(),true,h.data.paused or h.data.cooldown>0,"Submit").focus_mode=Control.FOCUS_NONE
		# 听力关必须先听到声音才能作答：桌面用「播放英文」按钮，移动端此前没有入口，
		# 而 heard 只由播放结束置位，缺这一环会一直停在 stopped 状态无法提交。
		# 位置放顶部空区：远征关的 skills 行被四个战技占满，压在那里会被盖住。
		if lesson_of(h)=="listening":
			# 只听不答题，暂停态也该能听：disabled 只跟播放中走，且用 accent 高亮，
			# 否则暗色调 disabled 样式在战场景上几乎不可见。
			button(h,"▶ 重听" if bool(h.data.get("heard",false)) else "▶ 听发音",Rect2(200,7,130,36),func():play_listening(h),true,bool(h.data.get("playing",false)),"MobileListen")
	for i in 4:
		var action=["surge","ward","tactic","chant"][i]
		if bool(h.data.get("stage",{}).get("studyMode",false)) and not h.DirectorBoss.active(h):continue
		var disabled=h.data.paused or h.data.cooldown>0 or (h.data.get("chanting",false) and i<3) or (Q.active(h) and h.data.choice.answered) or (s.energy<30 if i==0 else s.energy<20 or s.shield>=40 if i==1 else s.tacticUsed or s.normalHits<3 or (s.avatar=="mage" and s.energy>=100) if i==2 else s.energy<100)
		var b=button(h,"",Rect2(r.skills.position+Vector2(i*(r.skills.size.x+8)/4,0),Vector2((r.skills.size.x-24)/4,46)),func():use_skill(h,action),false,disabled,["Surge","Ward","Tactic","Chant"][i])
		b.focus_mode=Control.FOCUS_NONE
		var icon=TextureRect.new();icon.texture=h.textures.get("skill_"+(["surge","ward",str(s.avatar)+"_tactic",str(s.avatar)+"_ultimate"][i]))
		icon.expand_mode=TextureRect.EXPAND_IGNORE_SIZE;icon.stretch_mode=TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		icon.position=Vector2(6,7);icon.size=Vector2(28,28);icon.modulate=T.DIM if disabled else T.TEXT
		icon.mouse_filter=Control.MOUSE_FILTER_IGNORE;b.add_child(icon)
		var cost=Label.new();cost.text=["30","20","战技","大招"][i];cost.position=Vector2(35,12)
		cost.add_theme_font_override("font",h.font);cost.add_theme_font_size_override("font_size",12);cost.add_theme_color_override("font_color",T.DIM if disabled else T.GREEN)
		cost.mouse_filter=Control.MOUSE_FILTER_IGNORE;b.add_child(cost)

func lesson_of(h) -> String:
	# 关型在快照顶层 stage.lesson；state 是决斗态（hp/命中），不含 lesson。
	var stg=h.data.get("stage")
	if not stg is Dictionary:return ""
	return str(stg.get("lesson",""))

func play_listening(h) -> void:
	# 与桌面 main.gd.play_audio 同构：先查资源再发 audio，播完由 audio.finished 回 heard，
	# 否则 playing 会一直为真，stopped 不解，提交按钮永远无效。
	if h.data.get("paused",false) or bool(h.data.get("playing",false)):return
	var path="res://legacy_media"+str(h.data.get("audio",""))
	if ResourceLoader.exists(path):
		h.bridge.request("audio")
		var st:AudioStream=load(path)
		h.audio.stream=st
		h.audio.play()
		# 兜底解锁：静音、蓝牙断开、系统挂起音频上下文时 finished 不会来，
		# 关卡会永久停在 stopped。按音频时长给一次保底 heard（重听按钮始终可用，不削弱听的要求）。
		var dur:=3.0
		if st!=null and st.get_length()>0.0:dur=maxf(1.2,st.get_length()+0.5)
		var hh:Node=h
		h.get_tree().create_timer(dur).timeout.connect(func():
			if not is_instance_valid(hh):return
			if lesson_of(hh)!="listening":return
			if bool(hh.data.get("heard",false)):return
			if hh.bridge:hh.bridge.request("heard")
			else:hh.data["heard"]=true
			hh.rebuild())
		return
	# 本关真人音轨缺失时不能把题目锁死：退回到词表发音，播完同样回 heard。
	var word=h.data.get("word",{})
	if word is Dictionary and not str(word.get("word","")).is_empty():
		h.say("本关真人音轨缺失，已改用标准发音。")
		h.battle_audio.enqueue_word({"id":str(word.get("id",word.get("word",""))),"word":str(word.get("word",""))})
		# TTS 在无模型密钥时会静默失败，同样给保底解锁，不让题目锁死。
		var hs:Node=h
		h.get_tree().create_timer(5.0).timeout.connect(func():
			if not is_instance_valid(hs):return
			if lesson_of(hs)!="listening":return
			if bool(hs.data.get("heard",false)):return
			if hs.bridge:hs.bridge.request("heard")
			else:hs.data["heard"]=true
			hs.rebuild())
		return
	h.say("本关缺少音频文件，请检查 legacy_media。")
	h.rebuild()

func use_skill(h,action:String) -> void:
	if action=="chant" and is_instance_valid(h.field):
		if not h.data.get("chanting",false):h.saved_draft=h.field.text;h.field.text=""
		else:h.field.text=h.saved_draft
	h.bridge.request(action if action in ["tactic","chant"] else "prepare",{} if action in ["tactic","chant"] else {"spell":action})

func build_operators(h) -> void:
	var w=canvas.x
	for i in h.OPS.size():
		var index=i
		var b=button(h,"",operator_card_rect(i),func():h.operator_select.choose(h,index),false,false,"MobileOperator_"+h.OPS[i].id)
		b.add_theme_stylebox_override("normal",T.style(Color.TRANSPARENT,Color.TRANSPARENT))
		b.add_theme_stylebox_override("hover",T.style(Color(0.5,1,0.7,0.04),T.GREEN))
	var op=h.shown_operator();var info=h.RecruitmentUI.info(h,op.id)
	var left=w*0.5-24
	for i in 2:
		var kind=["tactic","ultimate"][i]
		button(h,"演示战技" if i==0 else "演示大招",Rect2(24+i*(left+8)/2,334,(left-8)/2,44),func():h.operator_select.tab=kind;h.operator_select.preview(h),false,h.slow_motion,"MobileSkill_"+kind)
	button(h,"当前出战" if h.profile().get("avatar","mage")==op.id else "选择干员" if info.unlocked else "解锁 · %d 哈弗币" % info.cost,Rect2(w*0.5+24,334,w*0.5-48,44),func():h.bridge.request("avatar" if info.unlocked else "unlock_avatar",{"id":op.id}),true,h.profile().get("avatar","mage")==op.id or (not info.unlocked and not info.affordable),"MobileRecruit")

func operator_card_rect(index:int) -> Rect2:
	var width=(canvas.x*0.5-40)/2
	return Rect2(24+(index%2)*(width+8),100+(index/2)*72,width,64)

func draw_operators(h) -> void:
	var op=h.shown_operator()
	for i in h.OPS.size():
		var item=h.OPS[i];var info=h.RecruitmentUI.info(h,item.id);var r=operator_card_rect(i)
		var selected=item.id==op.id
		h.draw_rect(r,T.SELECTED if selected else Color(T.INK,0.8))
		h.draw_rect(r,T.GREEN if selected else T.EDGE,false,1)
		h.image_cover(h.textures["portrait_"+item.id],Rect2(r.position,Vector2(54,64)))
		h.text_at(item.name,r.position.x+62,r.position.y+25,16,T.TEXT if selected else T.MUTED)
		if info.unlocked:h.text_at("当前出战" if h.profile().get("avatar","mage")==item.id else "已解锁",r.position.x+62,r.position.y+48,11,T.GREEN)
		else:h.CurrencyUI.amount(h,int(info.cost),r.position+Vector2(62,48),12,T.MUTED,false,13)
	var side=minf(260,canvas.x*0.5-24)
	h.text_at(op.name,canvas.x*0.5+24,84,24,T.TEXT)
	h.text_at(op.role,canvas.x*0.5+106,82,13,T.GREEN)
	h.draw_character(op.id,h.operator_select.tab if h.operator_select.playing else "idle",h.operator_select.clock if h.operator_select.playing else h.ui_time,Rect2(canvas.x*0.75-side/2,46,side,side))
	h.text_at(op.skill+" / "+op.ultimate,canvas.x*0.5+24,318,13,T.MUTED)

func m_collected(h) -> Array:
	var rows: Array = h.data.get("collection", [])
	var saved: Array = h.profile().get("notebook", {}).get("saved", [])
	if m_collection_filter == "review": return rows.filter(func(w): return w.get("needsReview", w.get("streak", 0) < 3))
	if m_collection_filter == "saved": return rows.filter(func(w): return saved.has(w.get("id")))
	return rows

func build_collection(h) -> void:
	var w=canvas.x;var ht=canvas.y
	button(h,"记忆曲线",Rect2(w-136,76,120,30),func():h.go("memory"),false,false,"MemoryEntry")
	var keys=["all","review","saved"];var labels=["全部","待巩固","收藏"]
	var tw=(w-32-16)/3
	for i in 3:
		var key=keys[i]
		button(h,labels[i],Rect2(16+i*(tw+8),112,tw,34),func():m_collection_filter=key;m_collection_page=0;h.rebuild(),m_collection_filter==key,false,"MobileColTab_"+key)
	var rows=m_collected(h)
	var per=4
	var pages=maxi(1,ceil(rows.size()/float(per)))
	m_collection_page=clampi(m_collection_page,0,pages-1)
	# build 阶段绘制会被丢弃：这里只记录条目几何，由 draw_collection 上屏。
	# 行距 50/高 46，避免第 4 行（298..344）压到 ht-52 起的翻页条。
	m_collection_rows=[]
	for i in mini(per,maxi(0,rows.size()-m_collection_page*per)):
		var wd:Dictionary=rows[m_collection_page*per+i]
		m_collection_rows.append({"rect":Rect2(16,152+i*50,w-32,44),"word":str(wd.get("word","")),
			"meaning":str(wd.get("meaning","")),
			"status":str(wd.get("memoryStatus","待独立回忆"))+" / "+str(wd.get("reviewIn","待安排")),
			"warn":bool(wd.get("needsReview",true))})
	button(h,"上一页",Rect2(16,ht-52,120,38),func():m_collection_page-=1;h.rebuild(),false,m_collection_page==0)
	button(h,"下一页",Rect2(w-136,ht-52,120,38),func():m_collection_page+=1;h.rebuild(),false,(m_collection_page+1)*per>=rows.size())
	var src={"all":"all","review":"wrong","saved":"saved"}.get(m_collection_filter,"all")
	button(h,"用本书%s训练" % {"all":"全部词","review":"错词","saved":"收藏词"}.get(m_collection_filter,"词汇"),Rect2(150,ht-52,w-300,38),func():
		h.bridge.request("study_settings",{"planMode":"custom","source":src,"recall":true});h.go("books"),true,false,"MobileColTrain")

func draw_collection(h) -> void:
	var w=canvas.x
	var titles={"all":"词汇仓库","review":"错词巩固","saved":"收藏词汇"}
	h.text_at(str(titles.get(m_collection_filter,"词汇仓库")),16,94,22,T.TEXT)
	if m_collection_rows.is_empty():
		label(h,"这里还没有词条。先学习一个词，这里会同步出现。",Rect2(16,170,w-32,60),15,T.MUTED)
	for item in m_collection_rows:
		var r:Rect2=item.rect
		h.draw_rect(r,T.PANEL)
		h.text_at(str(item.word),r.position.x+12,r.position.y+21,16,T.TEXT)
		h.text_at(str(item.meaning),r.position.x+150,r.position.y+21,12,T.MUTED,w-300)
		h.text_at(str(item.status),r.position.x+12,r.position.y+39,11,T.RED if item.warn else T.GREEN)

func build_memory(h) -> void:
	var w=canvas.x;var ht=canvas.y
	var mem:Dictionary=h.data.get("memory",{})
	button(h,"返回仓库",Rect2(w-136,86,120,30),func():h.go("collection"),false,false,"MemoryBack")
	# build 阶段绘制会被丢弃：文案与周历几何先记录，由 draw_memory 上屏。
	var today:Dictionary=h.data.get("study",{}).get("today",{})
	var week:Array=today.get("week",[])
	var chips:Array=[]
	for i in mini(7,week.size()):
		var day:Dictionary=week[i];var cx=w-16-(mini(7,week.size())-i)*24
		chips.append({"rect":Rect2(cx,124,20,16),"checked":bool(day.get("checked",false)),"label":"✓" if day.get("checked",false) else str(int(day.get("count",0)))})
	var rows:Array=mem.get("rows",[])
	var shown:Array=[]
	for i in mini(3,rows.size()):
		var row=rows[i]
		shown.append({"rect":Rect2(16,156+i*52,w-32,48),"word":str(row.get("word","")),
			"status":str(row.get("status","")),"review":"复习 "+str(row.get("reviewIn","待安排")),
			"stable":bool(row.get("stable",false))})
	m_memory={"stats":"已学 %d · 到期 %d · 较稳定 %d · 待回忆 %d" % [mem.get("seen",0),mem.get("due",0),mem.get("stable",0),mem.get("needsRecall",0)],
		"streak":"连续 %d 天 · 累计 %d 天" % [int(today.get("streak",0)),int(today.get("totalDays",0))],
		"chips":chips,"rows":shown,"miss":StudyCenter.miss_summary(h,4)}
	var page=int(mem.get("page",0));var pages=int(mem.get("pages",1))
	button(h,"上一页",Rect2(16,ht-52,110,38),func():h.bridge.request("memory_page",{"page":page-1});h.rebuild(),false,page==0)
	button(h,"下一页",Rect2(w-126,ht-52,110,38),func():h.bridge.request("memory_page",{"page":page+1});h.rebuild(),false,page+1>=pages)
	button(h,"复习到期词 · %d" % mem.get("due",0),Rect2(138,ht-52,w-276,38),func():h.bridge.request("review_start"),true,mem.get("due",0)==0,"MemoryReview")

func draw_memory(h) -> void:
	h.text_at("记忆曲线",16,94,22,T.TEXT)
	if m_memory.is_empty():return
	h.text_at(str(m_memory.stats),16,118,12,T.MUTED)
	# 打卡连续与周历：与桌面右栏同位信号，移到这里不挤占学习页概览条。
	h.text_at(str(m_memory.streak),16,136,11,T.GREEN)
	for chip in m_memory.chips:
		var r:Rect2=chip.rect
		h.draw_rect(r,T.SELECTED if chip.checked else T.DEEP)
		h.draw_rect(r,T.GREEN if chip.checked else T.EDGE,false,1)
		h.text_at(str(chip.label),r.position.x+6,136,10,T.GREEN if chip.checked else T.MUTED)
	for item in m_memory.rows:
		var r:Rect2=item.rect
		h.draw_rect(r,T.PANEL)
		h.text_at(str(item.word),r.position.x+12,r.position.y+22,16,T.TEXT)
		h.text_at(str(item.status),r.position.x+150,r.position.y+22,12,T.MUTED,canvas.x-300)
		h.text_at(str(item.review),r.position.x+12,r.position.y+40,11,T.GREEN if item.stable else T.MUTED)
	# 错因分布：证据链累计的规则可判细类，移动端只展示前 4 类。
	var miss=str(m_memory.miss)
	h.text_at(miss if not miss.is_empty() else "错因：暂无错题记录",16,322,11,T.MUTED if not miss.is_empty() else T.DIM,canvas.x-32)

func build_map(h) -> void:
	var w=canvas.x;var ht=canvas.y
	var stages:Array=h.data.get("stages",[])
	if stages.is_empty():return
	if m_selected_stage>=stages.size():m_selected_stage=0
	# 每屏 4 段：v31 的 6 段会压到「开始这段行动」按钮上，这里改成分段翻页。
	var per=4
	var pages=maxi(1,ceil(stages.size()/float(per)))
	var page=clampi(int(m_selected_stage/per),0,pages-1)
	for i in mini(per,stages.size()-page*per):
		var index=page*per+i
		var st:Dictionary=stages[index]
		var label=str(index+1).pad_zeros(2)+"  "+str(st.get("name",""))+("  ◆" if st.get("boss",false) else "")+("" if st.get("unlocked",false) else "  · 未解锁")
		button(h,label,Rect2(16,120+i*44,w-32,38),func():m_selected_stage=index;h.rebuild(),index==m_selected_stage,false,"MapStage_"+str(index))
	if pages>1:
		button(h,"‹ 上一段",Rect2(16,298,132,34),func():m_selected_stage=clampi((page-1)*per,0,stages.size()-1);h.rebuild(),false,page==0,"MapPagePrev")
		button(h,"下一段 ›",Rect2(w-148,298,132,34),func():m_selected_stage=clampi((page+1)*per,0,stages.size()-1);h.rebuild(),false,page+1>=pages,"MapPageNext")
	m_map_page=page;m_map_pages=pages
	var chosen:Dictionary=stages[m_selected_stage]
	button(h,"开始这段行动" if chosen.get("unlocked",false) else "完成前一关解锁",Rect2(16,ht-52,w-32,38),func():h.bridge.request("start",{"id":chosen.get("id")}),true,not chosen.get("unlocked",false),"MapStart")

func draw_map(h) -> void:
	h.text_at("远征航路",16,94,22,T.TEXT)
	if m_map_pages>1:
		h.text_at("第 %d / %d 段" % [m_map_page+1,m_map_pages],canvas.x*0.5-42,320,12,T.MUTED,84,true)

func build_growth(h) -> void:
	var w=canvas.x;var p=h.data.progression
	button(h,"领取 %d 哈弗币" % p.pending if p.pending>0 else "升级后领取奖励",Rect2(36,290,w*0.40-60,44),func():h.bridge.request("claim_levels"),true,p.pending<=0)
	for i in 2:
		var item=h.data.recruitment.supplies[i]
		var x=w*0.43;var area=w-x-36
		button(h,"购买 · %d 哈弗币" % item.cost,Rect2(x,166+i*138,(area-8)*0.56,40),func():h.bridge.request("buy_supply",{"id":item.id}),false,not item.affordable or item.owned>=item.max)
		button(h,"下场使用" if p.autoSupply[item.id] else "暂不使用",Rect2(x+(area-8)*0.56+8,166+i*138,(area-8)*0.44,40),func():h.bridge.request("supply_enabled",{"id":item.id,"enabled":not p.autoSupply[item.id]}),p.autoSupply[item.id])

func arrange_media(h) -> void:
	if not h.result_meme:return
	var meme=h.result_meme
	if h.page=="result":
		meme.show()
		var rect=Rect2(canvas.x*0.49,74,canvas.x*0.51-24,238)
		meme.video.position=rect.position;meme.video.size=rect.size;meme.picture.position=rect.position;meme.picture.size=rect.size
		meme.caption.position=Vector2(rect.position.x,rect.end.y-38);meme.caption.size=Vector2(rect.size.x,36);meme.caption.add_theme_font_size_override("font_size",14);meme.caption.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
		meme.caption.add_theme_stylebox_override("normal",T.style(Color(0.04,0.06,0.05,0.88),Color.TRANSPARENT))
		meme.reaction.position=rect.position+Vector2(rect.size.x-64,0);meme.reaction.size=Vector2(64,64)
		for b in [meme.replay_button,meme.pause_button,meme.mute_button]:b.hide()
	elif not meme.is_result and meme.visible:
		var r=battle_rects().scene;meme.picture.size=Vector2(60,60);meme.picture.position=r.position+Vector2(r.size.x-66,40)

func draw(h) -> void:
	var w=canvas.x;var ht=canvas.y
	h.draw_rect(Rect2(Vector2.ZERO,canvas),T.INK)
	if not h.font:return
	if portrait:
		h.text_at("请横置手机",28,ht*0.42,30,T.GREEN,w-56)
		var tip="横屏后继续选择计划与答题\n进行中的战斗会自动暂停"
		if OS.has_feature("web"): tip+="\n或点右上角「全屏」，会自动转为横屏"
		label(h,tip,Rect2(28,ht*0.47,w-56,140),17,T.MUTED)
		if h.result_meme:h.result_meme.hide()
		return
	if h.textures.has("hangar"):h.image_cover(h.textures.hangar,Rect2(Vector2.ZERO,canvas),Color(0.24,0.29,0.25))
	h.draw_rect(Rect2(0,0,w,50),Color("101914"))
	h.draw_line(Vector2(16,49),Vector2(w-16,49),T.EDGE,1)
	if h.page in ["battle","result"]:
		h.text_at("学习行动" if h.page=="battle" else "行动结算",116,31,17,T.TEXT)
	else:
		if h.textures.has("brand_icon"):h.draw_texture_rect(h.textures.brand_icon,Rect2(20,9,30,30),false)
		h.text_at("刘晓艳行动",58,33,18,T.TEXT)
		h.text_at("i+1 版",150,32,11,T.GREEN)
	if not h.bridge or not h.bridge.ready_to_play:label(h,"正在整备学习计划…",Rect2(24,130,w-48,80),22);return
	if h.page!="battle":
		h.CurrencyUI.amount(h,int(h.data.recruitment.coins),Vector2(w-175,31),13,T.TEXT,false,17)
	else:
		var mission=h.data.get("learningMission")
		if mission is Dictionary:h.text_at("本轮 %d / %d" % [h.data.lesson.completed,h.data.lesson.total],w-230,31,13,T.MUTED)
	match h.page:
		"passage":
			h.text_at("短文关",16,97,26,T.TEXT)
			h.text_at("桌面版功能",16,130,14,T.MUTED)
			return
		"battle":draw_battle(h)
		"result":
			var x=16;var area=w-32 if portrait else w*0.45-16
			h.text_at("任务完成" if h.state().outcome=="victory" else "回家吧，孩子",x,97,28,T.GREEN if h.state().outcome=="victory" else T.RED)
			var mission:Dictionary=h.data.get("learningMission",{})
			label(h,"本轮辨认 %d 词 / 待巩固 %d" % [mission.get("recognized",0),mission.get("needsReview",0)] if h.data.get("choice") is Dictionary else "本轮学习已记录",Rect2(x,116,area,48),17)
			label(h,"+%d XP   +%d 哈弗币" % [h.data.learningRewards.xp,h.data.learningRewards.coins],Rect2(x,165,area,42),23,T.GREEN)
			label(h,"辨认与拼写分开记录，按排期继续复习。",Rect2(x,211,area,38),13,T.MUTED)
			# 每日目标大于每轮词数时，不必退回计划页：这里直接推下一轮，直到今日目标满。
			var today:Dictionary=h.data.get("study",{}).get("today",{})
			var left=int(today.get("goal",20))-int(today.get("count",0))
			if left>0:
				var bw=w-32 if portrait else w*0.45-32
				button(h,"继续下一轮 · 今日还差 %d 词" % left,Rect2(x,250,bw,48),func():h.bridge.request("daily_start"),true,false,"MobileNextRound")
			elif not bool(today.get("checked",false)):
				var bw2=w-32 if portrait else w*0.45-32
				button(h,"完成今日打卡",Rect2(x,250,bw2,48),func():h.bridge.request("check_in"),true,false,"MobileCheckIn")
		"progression","arsenal","supplies":
			var p=h.data.progression
			h.draw_rect(Rect2(24,70,w*0.40-36,292),Color(T.DEEP,0.94))
			h.text_at("干员成长",36,103,22,T.TEXT)
			h.text_at("Lv.%d" % p.level,36,156,36,T.GREEN)
			h.text_at(p.title,36,183,14,T.MUTED)
			h.bar(Rect2(36,203,w*0.40-60,5),p.progress,p.required,T.GREEN)
			h.text_at("%d / %d XP" % [p.progress,p.required],36,231,14,T.TEXT)
			h.text_at("学习积累经验，升级领取奖励。",36,265,12,T.MUTED,w*0.40-60)
			for i in 2:
				var item=h.data.recruitment.supplies[i];var x=w*0.43
				h.draw_rect(Rect2(x-12,70+i*138,w-x-12,150 if i==0 else 154),Color(T.DEEP,0.94))
				h.text_at(item.name,x,104+i*138,20,T.TEXT)
				h.text_at("护甲 +%d" % item.shield if item.shield>0 else "能量 +%d" % item.energy,x,132+i*138,13,T.GREEN)
				h.text_at("库存 %d / %d" % [item.owned,item.max],w-124,132+i*138,12,T.MUTED)
		"memory":draw_memory(h)
		"collection":draw_collection(h)
		"map":draw_map(h)
		"spirits":
			h.text_at("特战干员",24,82,24,T.TEXT)
			draw_operators(h)
		"sound","voices":
			h.text_at("声音与动效",16,84,22,T.TEXT)
		_:
			draw_plan(h)
	arrange_media(h)

func draw_plan(h) -> void:
	var r=plan_area();var x=r.position.x;var area=r.size.x
	var stage_key={"cet4":"dam","cet6":"valley","ky":"city"}.get(draft_book,"dam")
	var hero=Rect2(16,60,x-34,318)
	h.image_cover(h.textures["scene_"+stage_key],hero,Color(0.55,0.61,0.55))
	h.draw_rect(Rect2(16,60,x-34,96),Color(0.03,0.06,0.04,0.68))
	h.text_at("学习行动",30,91,24,T.TEXT)
	var op=h.operator_for(h.profile().get("avatar","mage"))
	h.text_at(op.name+" / "+op.role,30,116,13,T.GREEN)
	var size=minf(270,x+4)
	h.draw_character(op.id,"idle",h.ui_time,Rect2(x*0.5-size/2,68,size,size))
	h.draw_rect(Rect2(16,326,x-34,52),Color(0.03,0.06,0.04,0.9))
	h.text_at("今日答对",30,347,12,T.MUTED)
	h.text_at("%d / %d 词" % [h.data.study.today.count,draft_goal],x-116,347,14,T.TEXT)
	h.bar(Rect2(30,361,x-62,4),h.data.study.today.count,draft_goal,T.GREEN)
	h.draw_rect(Rect2(x-12,58,area+24,328),Color(0.045,0.075,0.056,0.9))
	draw_overview(h)
	for i in 3:
		var book=h.data.books[i];var card=book_rect(i);var chosen=book.id==draft_book
		h.draw_rect(card,Color("21372a") if chosen else Color("17221c"))
		h.draw_rect(Rect2(card.position,Vector2(3,card.size.y)),T.GREEN if chosen else T.EDGE)
		h.text_at(["四级词书","六级词书","考研词书"][i],card.position.x+12,card.position.y+26,18,T.TEXT if chosen else T.MUTED)
		h.text_at("%d 词" % book.count,card.position.x+12,card.position.y+47,12,T.GREEN if chosen else T.DIM)
		h.text_at("已学 %d" % book.seen,card.position.x+12,card.position.y+67,11,T.MUTED)
		if chosen:h.draw_circle(card.end-Vector2(14,15),3,T.GREEN)
	h.text_at("训练方式",x,223,11,T.MUTED)
	h.text_at("每轮词数",x,308,11,T.MUTED)
	h.text_at("每日目标",x+(area-24)/2+24,308,11,T.MUTED)

func actor_rect(enemy:bool) -> Rect2:
	var scene:Rect2=battle_rects().scene
	var side=148.0 if enemy else 184.0
	return Rect2(Vector2(scene.position.x+scene.size.x*(0.77 if enemy else 0.23)-side/2,scene.end.y-side-6),Vector2(side,side))

func draw_battle(h) -> void:
	var r=battle_rects();var s:Dictionary=h.state()
	if s.is_empty():return
	h.image_cover(h.textures["scene_"+h.SceneCatalog.current(h)],r.scene,Color(0.80,0.84,0.80))
	var scene:Rect2=r.scene
	h.draw_character(str(s.avatar),h.skill_effects.body_action() if not h.skill_effects.body_action().is_empty() else h.character_action(false),h.skill_effects.age if h.skill_effects.active() else h.ui_time,actor_rect(false))
	var enemy=str(h.data.stage.monster)
	h.draw_character(enemy,h.character_action(true),h.ui_time,actor_rect(true))
	if h.fx_time>0 and h.fx_kind in ["hit","hurt"]:h.draw_shooting(T.FX_TIME-h.fx_time,h.fx_kind=="hurt",Vector2.ZERO)
	if h.skill_effects.active():
		var actor=h.skill_effects.actor
		var frames=h.skill_effects.textures.get(actor,[])
		if not frames.is_empty():h.draw_texture_rect(frames[mini(3,int(h.skill_effects.age*4))],Rect2(scene.position+Vector2(52,36),Vector2(80,80)),false)
	h.bar(Rect2(scene.position+Vector2(8,8),Vector2(scene.size.x*0.42,4)),s.playerHp,140,T.GREEN)
	h.bar(Rect2(scene.position+Vector2(scene.size.x*0.55,8),Vector2(scene.size.x*0.42-8,4)),s.botHp,s.enemyMaxHp,T.RED)
	h.draw_rect(Rect2(scene.position+Vector2(0,scene.size.y-24),Vector2(scene.size.x,24)),Color(0.03,0.06,0.04,0.72))
	var ai=h.data.get("ai",{})
	if str(ai.get("state",""))=="done" and str(ai.get("word",""))==str(h.data.get("lastAnswer",{}).get("word","")):
		var box=Rect2(scene.position.x+8,scene.position.y+scene.size.y-104,scene.size.x-16,78)
		h.draw_rect(box,Color(0.02,0.05,0.03,0.88))
		h.wrapped(str(ai.get("text","")),Rect2(box.position+Vector2(10,8),box.size-Vector2(20,14)),11,T.GREEN)
	h.text_at("生命 %d" % s.playerHp,scene.position.x+8,scene.end.y-8,12,T.TEXT)
	h.text_at("敌方 %d" % s.botHp,scene.end.x-90,scene.end.y-8,12,T.TEXT)
	var q=h.data.get("choice")
	h.panel(r.question,T.SURFACE)
	if q is Dictionary:
		var title="选择中文意思" if q.mode=="choose_meaning" else "选择英文单词" if q.mode=="choose_word" else "听发音，选择图片" if q.mode=="listen_picture" else "听发音，选英文释义" if q.mode=="listen_gloss" else "把例句归入对应框架" if q.mode=="worldview_classify" else "补出必须显性化的成分" if q.mode=="worldview_restore" else "把句子归入具体句型" if q.mode=="worldview_skeleton" else "看句子，填入框架词" if q.mode=="worldview_cloze" else "把打乱的词排成句子" if q.mode=="worldview_order" else "选出框架用得对的一句" if q.mode=="worldview_fix" else "听发音，选择意思"
		var head=title
		if q.answered:
			head="看清正确答案" if not q.correct else "答对了"
			var card=h.data.get("lastAnswer",{})
			if card is Dictionary and card.get("retention")!=null: head+=" · 保留 %d%%" % int(card.get("retention"))
		h.text_at(head,r.question.position.x+12,r.question.position.y+23,13,T.GREEN if not q.answered or q.correct else T.RED)
		if q.mode in ["listen_meaning","listen_picture","listen_gloss"] and not q.answered:
			# 拼写不上屏：题目只有声音，进入题目自动播一次，可点重听。
			if h.listen_audio_token!=q.token:
				h.listen_audio_token=q.token
				h.battle_audio.enqueue_word({"id":q.token,"word":str(q.get("speak",""))})
			label(h,"先听发音，再选图片" if q.mode=="listen_picture" else "先听发音，再选一条英文释义" if q.mode=="listen_gloss" else "先听发音，再选意思",Rect2(r.question.position+Vector2(12,26),r.question.size-Vector2(24,28)),15,T.MUTED)
		else:
			var revealed=Q.shown_zh.get(str(q.token),false)
			label(h,str(h.data.lastAnswer.word) if q.answered else q.prompt,Rect2(r.question.position+Vector2(12,26),r.question.size-Vector2(24,28)),14 if q.answered else 19 if q.mode=="choose_word" or q.mode=="worldview_classify" or q.mode=="worldview_restore" or q.mode=="worldview_skeleton" or q.mode=="worldview_cloze" or q.mode=="worldview_order" or q.mode=="worldview_fix" else 27,T.TEXT)
			if q.answered:
				# 中文要自己点开：先确认听懂了，再对答案。
				if revealed:
					h.text_at(str(h.data.lastAnswer.meaning).split(";")[0].split("；")[0],r.question.position.x+12,r.question.position.y+58,11,T.MUTED,r.question.size.x-24,true)
				else:
					button(h,"看中文",Rect2(r.question.position.x+r.question.size.x-78,r.question.position.y+54,66,26),func():Q.shown_zh[str(q.token)]=true;h.rebuild(),false,false,"MobileShowZh")
			if q.answered:
				var answered=h.data.get("word")
				if answered is Dictionary and not str(answered.get("example","")).is_empty():
					h.text_at(str(answered.get("example","")),r.question.position.x+12,r.question.position.y+80,10,T.DIM,r.question.size.x-24,true)
	else:
		h.text_at("输入短语释放大招" if h.data.get("chanting",false) else "拼写正确" if h.data.get("answerFeedback",false) else "根据提示拼写",r.question.position.x+12,r.question.position.y+22,12,T.GREEN)
		label(h,str(h.data.get("prompt","")),Rect2(r.question.position+Vector2(12,30),r.question.size-Vector2(24,38)),22 if str(h.data.get("prompt","")).length()<20 else 15,T.TEXT)
	var comms=h.Communications.presentation(h)
	var caption=str(comms.caption)
	var notice=h.error_text if not h.error_text.is_empty() else h.level_notice if h.level_notice_time>0 else ""
	if not notice.is_empty():
		h.text_at(notice,r.caption.position.x,r.caption.position.y+13,12,T.GREEN,r.caption.size.x)
		label(h,caption,Rect2(r.caption.position+Vector2(0,16),r.caption.size-Vector2(0,16)),12,T.MUTED)
	else:label(h,caption,r.caption,13,T.MUTED)
