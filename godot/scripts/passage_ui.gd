extends RefCounted
const T=preload("res://scripts/design_tokens.gd")

static func shot(h) -> Dictionary:
	var ai=h.data.get("ai",{})
	if not ai is Dictionary:return {}
	var p=ai.get("passage",{})
	return p if p is Dictionary else {}

static func build(h) -> void:
	var p=shot(h)
	var state=str(p.get("state","idle"))
	h.button("返回基地",Rect2(1056,80,192,36),func():h.go("home"),false,false).add_theme_font_size_override("font_size",15)
	if state=="done" and not bool(p.get("answered",false)):
		var opts:Array=(p.get("question",{}) as Dictionary).get("options",[])
		for i in mini(3,opts.size()):
			var b=h.button("%d.  %s" % [i+1,str(opts[i])],Rect2(800,332+i*58,432,48),func():h.bridge.request("passage_answer",{"index":i}),false,false)
			b.add_theme_font_size_override("font_size",15)
			b.clip_text=true
			b.name="PassageOption%d"%i
	if state in ["done","error","unconfigured","idle"]:
		h.button("换一段  ›",Rect2(800,512,208,42),func():h.bridge.request("passage_next"),false,false).add_theme_font_size_override("font_size",16).name="PassageNext"

static func draw(h) -> void:
	var p=shot(h)
	var state=str(p.get("state","idle"))
	h.text_at("短文关",32,116,T.FONT_PAGE,T.TEXT)
	h.text_at("按你的已学词现场生成 · 每句最多一个新词",208,113,16,T.MUTED)
	var prog=h.data.get("passage",{})
	if prog is Dictionary and int(prog.get("done",0))>0:
		h.text_at("第 %d 段  ·  读懂 %d 段" % [int(prog.get("index",0))+1,int(prog.get("correct",0))],900,113,15,T.GREEN)
	h.panel(Rect2(32,142,748,540),T.SURFACE)
	h.panel(Rect2(800,142,448,540),T.SURFACE)
	if state=="unconfigured":
		h.text_at("先在设置里填中转地址与密钥",64,190,22,T.TEXT,660)
		h.wrapped("短文关要现场调用模型写句子，密钥只存在本机浏览器。填好后回到这里点「换一段」。",Rect2(64,240,660,120),16,T.MUTED)
		return
	if state=="loading" or state=="idle":
		h.text_at("正在按你的已学词写这一段…",64,190,22,T.TEXT,660)
		h.bar(Rect2(64,232,420,3),0.5,1.0,T.GREEN)
		h.wrapped("生成时会反复检查：句子是否只用了你学过的词、每句是否只多一个生词、题目是否只考这一段的内容。不合格会重写一次。",Rect2(64,268,660,120),15,T.MUTED)
		return
	if state=="error":
		h.text_at("这一段没写出来",64,190,22,T.RED,660)
		h.wrapped("原因："+str(p.get("error","未知错误"))+"\n可以点右侧「换一段」重试，或直接返回基地继续普通练习。",Rect2(64,240,660,160),15,T.MUTED)
		return
	var y=178
	for i in p.get("sentences",[]).size():
		var line=str(p.get("sentences",[])[i])
		h.wrapped(line,Rect2(60,y,690,68),19,T.TEXT)
		y+=int(26+34*ceil(maxf(1.0,float(line.length())/52.0)))
		if y>400:break
	var q:Dictionary=p.get("question",{})
	h.draw_line(Vector2(60,424),Vector2(720,424),T.EDGE)
	h.wrapped(str(q.get("stem","")),Rect2(60,436,690,60),16,T.GREEN)
	var fresh:Array=p.get("newWords",[])
	h.text_at("目标词 "+str(p.get("word",""))+("　本段新词 "+", ".join(fresh) if not fresh.is_empty() else "　本段没有新词"),60,512,14,T.MUTED,690)
	if bool(p.get("answered",false)):
		var ok=bool(p.get("correct",false))
		h.text_at("✓ 读懂了" if ok else "✗ 这一段的意思还差一点",60,548,18,T.GREEN if ok else T.RED)
		var ans=int((q as Dictionary).get("answer",0))
		h.wrapped("正确答案："+str((q.get("options",[]) as Array)[ans] if (q.get("options",[]) as Array).size()>ans else ""),Rect2(60,578,690,60),15,T.MUTED)
	else:
		h.text_at("选一个最符合这段的说法",60,548,15,T.MUTED)
	h.text_at("答案只考这一段，选项不出现新词",812,170,13,T.MUTED)