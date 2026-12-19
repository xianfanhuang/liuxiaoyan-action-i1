extends RefCounted
const T=preload("res://scripts/design_tokens.gd")
const DirectorBoss=preload("res://scripts/director_boss.gd")
const MODES=["spelling","choose_meaning","choose_word","listen_meaning","listen_picture","worldview_map","worldview_flow","worldview_classify","worldview_restore","worldview_skeleton","worldview_cloze","worldview_order","worldview_fix"]
const NAMES=["拼写单词","看词选义","看义选词","听音选义","听音选图","看框架选画面","看句子判流向","例句归框架","补显性成分","句型归类","看句子填空","排词成句","改错成句"]
const LISTEN_MODES=["listen_meaning","listen_picture","listen_gloss"]
const E=preload("res://scripts/emoji_tex.gd")
static var shown_zh={}
static func active(h) -> bool:return h.data.get("choice") is Dictionary and not h.data.get("chanting",false)
static func option(h,item:Dictionary,index:int,rect:Rect2,size_px:int=16) -> Button:
	var q:Dictionary=h.data.choice
	var locked=bool(q.answered) or h.data.get("paused",false) or h.data.get("stopped",false)
	var edge=T.GREEN if q.get("correctId","")==item.id else T.RED if q.get("selected","")==item.id else T.EDGE
	var b=h.button("",rect,func():h.bridge.request("choose",{"token":q.token,"option":item.id}),false,locked)
	b.clip_contents=true;b.name="ChoiceOption_%d" % index;b.tooltip_text=item.label
	b.add_theme_stylebox_override("disabled",T.style(T.SELECTED if edge==T.GREEN else T.DEEP,edge,2 if edge!=T.EDGE else 1))
	var letter=Label.new();letter.text=["A","B","C","D"][index];letter.position=Vector2(12,0);letter.size=Vector2(24,rect.size.y)
	letter.vertical_alignment=VERTICAL_ALIGNMENT_CENTER;letter.add_theme_color_override("font_color",edge if edge!=T.EDGE else T.MUTED);letter.add_theme_font_size_override("font_size",17);letter.mouse_filter=Control.MOUSE_FILTER_IGNORE;b.add_child(letter)
	# 听音选图：选项只有图，不含任何文字（中文和英文拼写都不上屏）。
	var icon=str(item.get("icon",""))
	if not icon.is_empty():
		b.tooltip_text=""
		var texture=E.tex(icon)
		var side=minf(rect.size.y-14.0,minf(rect.size.x-58.0,56.0))
		if texture!=null:
			var art=TextureRect.new();art.texture=texture
			art.expand_mode=TextureRect.EXPAND_IGNORE_SIZE;art.stretch_mode=TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			art.size=Vector2(side,side);art.position=Vector2(44+maxf(0.0,(rect.size.x-54.0-side)/2.0),(rect.size.y-side)/2.0)
			art.mouse_filter=Control.MOUSE_FILTER_IGNORE;b.add_child(art)
		else:
			# 取不到字形时不留白块，直接显示字母序号，题目仍然可答。
			var mark=Label.new();mark.text="?";mark.position=Vector2(44,0);mark.size=rect.size-Vector2(54,0)
			mark.vertical_alignment=VERTICAL_ALIGNMENT_CENTER;mark.add_theme_font_size_override("font_size",18)
			mark.add_theme_color_override("font_color",T.MUTED);mark.mouse_filter=Control.MOUSE_FILTER_IGNORE;b.add_child(mark)
		return b
	var label=Label.new();label.text=item.label;label.position=Vector2(44,7);label.size=rect.size-Vector2(54,14)
	label.autowrap_mode=TextServer.AUTOWRAP_ARBITRARY;label.vertical_alignment=VERTICAL_ALIGNMENT_CENTER;label.clip_text=true
	label.add_theme_font_override("font",h.font);label.add_theme_font_size_override("font_size",mini(size_px,13) if item.label.length()>28 else size_px);label.add_theme_color_override("font_color",T.TEXT if edge!=T.RED else T.RED);label.mouse_filter=Control.MOUSE_FILTER_IGNORE;b.add_child(label);label.size=rect.size-Vector2(54,14)
	return b
static func build(h) -> void:
	if not active(h):return
	for child in h.ui.get_children():
		if child is Control and child.position.y>=420 and child.position.y<604:
			h.ui.remove_child(child);child.queue_free()
	h.field=null
	for i in 4:option(h,h.data.choice.options[i],i,Rect2(648+(i%2)*300,450+(i/2)*74,284,66),14)
	# 学习关去战斗化：只留血条、连击与进度，战技与大招留给挑战关。
	var study_only=bool(h.data.get("stage",{}).get("studyMode",false)) and not DirectorBoss.active(h)
	for i in (0 if study_only else 4):
		var action=["surge","ward","tactic","chant"][i]
		var label=["Q 强化射击","E 装甲掩护","Z "+h.shown_operator().skill,"C 短语大招"][i]
		var s=h.state()
		var locked=h.data.choice.answered or h.data.paused or (s.energy<30 if i==0 else s.energy<20 if i==1 else s.tacticUsed or s.normalHits<3 if i==2 else s.energy<100)
		var b=h.button(label,Rect2(48+i*106,557,98,35),func():h.bridge.request(action if action in ["tactic","chant"] else "prepare",{} if action in ["tactic","chant"] else {"spell":action}),false,locked)
		b.name=["Surge","Ward","Tactic","Chant"][i];b.add_theme_font_size_override("font_size",12)
	if h.data.choice.mode in LISTEN_MODES and not h.data.choice.answered:
		h.button("▶ 重听发音",Rect2(48,494,168,40),func():h.battle_audio.enqueue_word({"id":h.data.choice.token,"word":str(h.data.choice.get("speak",""))}),false,h.data.paused).name="ListenReplay"
	if h.data.choice.answered:h.button("下一题",Rect2(480,557,120,35),func():h.bridge.request("choice_next",{"token":h.data.choice.token}),true,h.data.paused).name="ChoiceNext"
	if h.data.choice.answered and bool(h.data.get("ai",{}).get("configured",false)):h.button("AI 讲解",Rect2(612,557,120,35),func():h.ai_ask(str(h.data.lastAnswer.word),str(h.data.lastAnswer.meaning)),false,h.data.paused).name="AiExplain"
static func draw(h) -> void:
	if not active(h):return
	var q:Dictionary=h.data.choice
	h.draw_rect(Rect2(32,420,1216,184),T.INK)
	h.panel(Rect2(32,420,584,184),T.SURFACE)
	h.panel(Rect2(632,420,616,184),T.SURFACE)
	h.text_at("看框架，选对应的画面" if q.mode=="worldview_map" else "看句子，判断能量流向" if q.mode=="worldview_flow" else "把例句归入对应框架" if q.mode=="worldview_classify" else "补出必须显性化的成分" if q.mode=="worldview_restore" else "把句子归入具体句型" if q.mode=="worldview_skeleton" else "看句子，填入框架词" if q.mode=="worldview_cloze" else "把打乱的词排成句子" if q.mode=="worldview_order" else "选出框架用得对的一句" if q.mode=="worldview_fix" else "看单词，选择对应意思" if q.mode=="choose_meaning" else "看意思，选择对应单词" if q.mode=="choose_word" else "听发音，选择对应图片" if q.mode=="listen_picture" else "听发音，选择英文释义" if q.mode=="listen_gloss" else "听发音，选择对应意思",48,447,15,T.GREEN)
	h.text_at("选择一个答案" if not q.answered else "辨认正确" if q.correct else "正确答案已标绿",648,442,13,T.GREEN if not q.answered or q.correct else T.RED)
	if q.answered:
		h.text_at(h.data.lastAnswer.word,48,483,29,T.TEXT,548,true)
		# 中文默认不出现：先让学生自己确认刚才听懂的是什么，想看再看。
		if shown_zh.get(str(q.token),false):
			h.wrapped(h.data.lastAnswer.meaning,Rect2(48,510,548,28),14,T.MUTED)
		else:
			h.button("看中文释义",Rect2(452,508,144,28),func():shown_zh[str(q.token)]=true;h.rebuild())
		var answered_word=h.data.get("word",{})
		var ai=h.data.get("ai",{})
		var ai_same=str(ai.get("word",""))==str(h.data.lastAnswer.word)
		var ai_done=ai_same and str(ai.get("state",""))=="done"
		if ai_done:
			h.wrapped(str(ai.get("text","")),Rect2(48,542,548,56),11,T.GREEN)
		else:
			var example=str(answered_word.get("example","")) if answered_word is Dictionary else ""
			if not example.is_empty():
				h.text_at(example,48,542,12,T.TEXT,548,true)
				var example_zh=str(answered_word.get("translation",""))
				if not example_zh.is_empty(): h.text_at(example_zh,48,560,12,T.DIM,548,true)
			if ai_same and str(ai.get("state",""))=="loading":
				h.text_at("AI 讲解 · 生成中…",48,586,11,T.MUTED,548,true)
			elif ai_same and str(ai.get("state","")) in ["error","unconfigured"]:
				h.text_at("AI 讲解 · "+str(ai.get("text","")),48,586,11,T.RED,548,true)
	elif q.mode in LISTEN_MODES:
		# The spelling stays hidden on purpose: the audio is the prompt.
		if h.listen_audio_token!=q.token:
			h.listen_audio_token=q.token
			h.battle_audio.enqueue_word({"id":q.token,"word":str(q.get("speak",""))})
		h.text_at("先听发音，再选图片" if q.mode=="listen_picture" else "先听发音，再选一条英文释义" if q.mode=="listen_gloss" else "先听发音，再选意思",48,584,13,T.MUTED)
	else:
		h.wrapped(q.prompt,Rect2(48,490,548,48),24 if q.mode=="choose_meaning"||q.mode=="worldview_map" else 19,T.TEXT)
