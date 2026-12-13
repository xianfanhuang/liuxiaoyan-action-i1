extends RefCounted
const T=preload("res://scripts/design_tokens.gd")
const CARD_ORIGIN=Vector2(32,154)
const CARD_SIZE=Vector2(392,278)
const CARD_STEP=412
const TITLES={"cet4":"大学英语四级","cet6":"大学英语六级","ky":"考研英语"}
const CODES={"cet4":"CET / 04","cet6":"CET / 06","ky":"POSTGRAD"}
const NOTES={"cet4":"从基础词汇开始，建立日常积累。","cet6":"扩展词汇范围，巩固辨析与拼写。","ky":"面向考研词汇标签的系统学习。"}

static func open(h) -> void:
	h.book_draft={"id":h.data.bookSettings.selected,"batch":h.data.study.settings.batch,"goal":h.data.study.settings.goal}
	h.book_setup_open=true;h.rebuild()

static func close(h) -> void:
	h.book_setup_open=false;h.rebuild()

static func choose(h,key:String,value) -> void:
	h.book_draft[key]=value;h.rebuild()

static func build(h) -> void:
	h.button("返回今日计划",Rect2(1024,80,224,36),func():close(h)).add_theme_font_size_override("font_size",15)
	for i in h.data.books.size():
		var book:Dictionary=h.data.books[i]
		var selected=h.book_draft.id==book.id
		var b=h.button("",Rect2(CARD_ORIGIN+Vector2(i*CARD_STEP,0),CARD_SIZE),func():choose(h,"id",book.id))
		b.name="Book_"+book.id
		b.add_theme_stylebox_override("normal",T.style(Color.TRANSPARENT,T.GREEN if selected else T.EDGE,2 if selected else 1))
		b.add_theme_stylebox_override("hover",T.style(Color(T.GREEN,0.06),T.GREEN,2))
		b.tooltip_text="ECDICT 开源词库 · 已学进度与复习记录保留。"
	# 每轮词数：5/10/15 一组，同一比例 ×10 得到 50/100/150。
	var bboost=h.book_draft.batch>15
	var bgw=(336-18)/4
	for i in 3:
		var base=[5,10,15][i]
		var value=base*10 if bboost else base
		var b=h.button("%d 词" % value,Rect2(48+i*(bgw+6),508,bgw,42),func():choose(h,"batch",base*10 if bboost else base),h.book_draft.batch==value)
		b.name="Batch_"+str(value);b.add_theme_font_size_override("font_size",17)
	var batch_btn=h.button("÷10" if bboost else "×10",Rect2(48+3*(bgw+6),508,bgw,42),func():choose(h,"batch",int(ceil(h.book_draft.batch/10.0)) if bboost else mini(h.book_draft.batch*10,150)),bboost)
	batch_btn.name="BatchBoost";batch_btn.add_theme_font_size_override("font_size",17)
	# 每日目标：5/10/20/30 一组，×10 得到同比例的 50/100/200/300（封顶 300）。
	var boost=h.book_draft.goal>30
	var gap=6
	var gw=(456-gap*4)/5
	var tiers=[5,10,20,30]
	for i in 4:
		var base=tiers[i]
		var value=mini(base*10,300) if boost else base
		var b=h.button("%d 词" % value,Rect2(452+i*(gw+gap),508,gw,42),func():choose(h,"goal",mini(base*10,300) if boost else base),h.book_draft.goal==value)
		b.name="Goal_"+str(value);b.add_theme_font_size_override("font_size",17)
	var boost_btn=h.button("÷10" if boost else "×10",Rect2(452+4*(gw+gap),508,gw,42),func():choose(h,"goal",int(ceil(h.book_draft.goal/10.0)) if boost else mini(h.book_draft.goal*10,300)),boost)
	boost_btn.name="GoalBoost";boost_btn.add_theme_font_size_override("font_size",17)
	var save=h.button("保存词书与计划",Rect2(920,508,304,42),func():h.bridge.request("book_plan_save",h.book_draft.duplicate()),true)
	save.name="SaveBookPlan";save.add_theme_font_size_override("font_size",19)

static func draw(h) -> void:
	h.text_at("选择词书",32,113,30,T.TEXT)
	h.text_at("选定一本词书，把学习变成每天的行动。",222,111,14,T.MUTED)
	for i in h.data.books.size():
		var book:Dictionary=h.data.books[i]
		var selected=h.book_draft.id==book.id
		var r=Rect2(CARD_ORIGIN+Vector2(i*CARD_STEP,0),CARD_SIZE)
		var x=r.position.x;var y=r.position.y
		h.draw_rect(r,T.SURFACE)
		h.draw_rect(Rect2(x,y,6,CARD_SIZE.y),T.GREEN if selected else T.EDGE)
		h.text_at(CODES[book.id],x+24,y+35,15,T.GREEN if selected else T.MUTED,-1,true)
		h.text_at("待保存" if selected and h.data.bookSettings.selected!=book.id else "当前词书" if h.data.bookSettings.selected==book.id else "词汇专项",x+302,y+35,12,T.GREEN if selected else T.DIM)
		h.text_at(TITLES[book.id],x+24,y+79,27,T.TEXT)
		h.text_at("%d" % int(book.count),x+24,y+123,32,T.GREEN if selected else T.TEXT,-1,true)
		h.text_at("个词条",x+128,y+120,13,T.MUTED)
		h.text_at(NOTES[book.id],x+24,y+153,12,T.MUTED,344)
		h.draw_line(Vector2(x+24,y+171),Vector2(x+368,y+171),T.EDGE)
		h.text_at("已学 %d" % book.seen,x+24,y+195,13,T.TEXT)
		h.text_at("未学 %d" % maxi(0,book.count-book.seen),x+138,y+195,13,T.MUTED)
		h.text_at("到期 %d" % book.get("due",0),x+274,y+195,13,T.GREEN if book.get("due",0)>0 else T.MUTED)
		h.bar(Rect2(x+24,y+208,344,4),book.seen,book.count,T.GREEN)
		var sample:PackedStringArray=[]
		for j in mini(3,book.preview.size()):sample.append(book.preview[j].word)
		h.text_at(" · ".join(sample),x+24,y+242,12,T.MUTED,344,true)
		h.text_at("ECDICT / 开源词库筛选",x+24,y+262,10,T.DIM)
	h.panel(Rect2(32,450,1216,152),T.SURFACE)
	h.text_at("每轮词数",48,482,18,T.TEXT)
	h.text_at("每日总目标",452,482,18,T.TEXT)
	h.text_at(TITLES[h.book_draft.id],920,482,18,T.GREEN)
	h.text_at("熟悉与回忆合为一轮",48,574,12,T.MUTED)
	h.text_at("到期复习优先，再补新词；词书之间共用每日目标。",452,574,12,T.MUTED,420)
	h.text_at("每轮 %d 词 · 每日 %d 词" % [h.book_draft.batch,h.book_draft.goal],920,574,12,T.MUTED)
	h.text_at("保存后用于后续计划；当前行动与历史学习记录保留。",32,140,12,T.DIM,860)
