function getGender(d){
  const candidates = [
    "Gender","gender","Gender of kids","Gender_of_kids","GENDER",
    "Sex","sex","Child_Sex","Kid_Sex"
  ];
  let raw = null;
  for (const k of candidates) if (d[k] != null && d[k] !== "") { raw = String(d[k]).trim(); break; }
  if (!raw) return null;
  const s = raw.toLowerCase();
  if (["female","f","girl","girls"].includes(s)) return "female";
  if (["male","m","boy","boys"].includes(s)) return "male";
  if (["0","1"].includes(s)) return s === "1" ? "male" : "female";
  return null;
}

// drawFlower: returns the root <g class="flower"> so caller can add events
// cfg: { scoreR, blockScale, stemLen }  (stemLen: ()=>number fixed)
function drawFlower(g, child, tooltip, cfg) {
  const CFG = {
    STEM_STROKE: 2,
    BLOCK_W: 5,
    PETAL_LEN: 20,
    PETAL_WIDTH: 9,
    BUD_BRANCH: 18,
    BUD_OFFSET: 20,
    scoreR: cfg.scoreR,
    blockScale: cfg.blockScale,
    stemLen: cfg.stemLen
  };

  const gender = getGender(child);
  const genderColor = gender === "female"
    ? { fill:"rgba(255, 77, 109, .22)", stroke:"#ff4d6d" }
    : gender === "male"
    ? { fill:"rgba(106, 13, 173, .22)", stroke:"#6a0dad" }
    : { fill:"rgba(220, 0, 62, .18)", stroke:"#e43131" };

  const id = child.Child_ID || child.ID || child["Child_ID"] || "Unknown ID";
  const tip = {
  show(html, e){
    const padX = 28;   // horizontal gap from cursor
    const padY = 18;    // slight vertical offset
    const maxW = 260;  // expected tooltip width for overflow logic

    // Start by placing tooltip to the RIGHT of the cursor
    let x = e.pageX + padX;
    let y = e.pageY - padY;

    // If it would overflow off the right edge, flip to the LEFT of the cursor
    const rightEdge = window.pageXOffset + window.innerWidth - 12; // 12px margin
    if (x + maxW > rightEdge) x = e.pageX - padX - maxW;

    tooltip
      .transition().duration(100).style("opacity", 1);

    tooltip
      .html(`<div><b>${id}</b></div>${html}`)
      .style("left", x + "px")
      .style("top",  y + "px");
  },
  hide(){
    tooltip.transition().duration(120).style("opacity", 0);
  }
};


  const root = g.append("g").attr("class","flower");

  // 1) Block (weight change)
  const baseH = CFG.blockScale(Math.max(0, +child.WeightChange || 0));
  root.append("rect")
    .attr("x", -CFG.BLOCK_W/2).attr("y", 0)
    .attr("width", CFG.BLOCK_W).attr("height", baseH)
    .attr("fill", "lightgrey").attr("stroke", "black")
    .on("mouseover",(e)=>tip.show(`<b>Weight Change</b>: ${( +child.WeightChange || 0 ).toFixed(2)}`,e))
    .on("mouseout", tip.hide);

  // fixed stem length (from cfg)
  const stemLen = CFG.stemLen();

  // 2) Buds mid-stem
  const budsY = baseH + stemLen * 0.5;
  [
    {x2:-CFG.BUD_BRANCH, y2: budsY + CFG.BUD_OFFSET},
    {x2:0,                y2: budsY + CFG.BUD_OFFSET + 3},
    {x2: CFG.BUD_BRANCH,  y2: budsY + CFG.BUD_OFFSET}
  ].forEach((seg,i)=>{
    root.append("line").attr("x1",0).attr("y1",budsY)
      .attr("x2",seg.x2).attr("y2",seg.y2).attr("stroke","black");
    const attended = i < (+child.Followup_Visits_Attended || 0);
    root.append("circle")
      .attr("class", attended ? "bud filled" : "bud")
      .attr("r", 4.2)
      .attr("cx", seg.x2).attr("cy", seg.y2)
      .on("mouseover", (e)=>tip.show(`<b>Follow-up #${i+1}</b>: ${attended ? "Attended ✅":"Missed"}`,e))
      .on("mouseout", tip.hide);
  });

  // 3) Stem
  const stemEnd = baseH + stemLen;
  root.append("line")
    .attr("x1",0).attr("y1",baseH)
    .attr("x2",0).attr("y2",stemEnd)
    .attr("class","stem")
    .attr("stroke-width", CFG.STEM_STROKE)
    .on("mouseover",(e)=>tip.show(`<b>Stem</b>: connector`,e))
    .on("mouseout", tip.hide);

  // 4) Head
  const head = root.append("g").attr("transform", `translate(0,${stemEnd})`);
  head.append("circle").attr("cx",0).attr("cy",0).attr("r",3).attr("fill","red");

  const s = +child.Parent_Satisfaction_Score || 0;
  const r = CFG.scoreR(s);

  // Satisfaction circle — inline styles so CSS can’t override
  head.append("circle")
    .attr("class","head-circle")
    .attr("cx",0).attr("cy", r).attr("r", r)
    .style("fill",  genderColor.fill)
    .style("stroke",genderColor.stroke)
    .on("mouseover",(e)=>tip.show(
      `<b>Parent Satisfaction</b>: ${s.toFixed(1)}<br><b>Gender</b>: ${child.Gender ?? "n/a"}`, e))
    .on("mouseout", tip.hide);

  // Petals: top3 full; bottom2 shorter + narrower; ensure outside circle
  function lensPathOut(len, width, ax=0, ay=0){
    const x0=ax, y0=ay, x1=ax, y1=ay + len;
    const rx=width, ry=len/1.8;
    return `M ${x0},${y0} A ${rx},${ry} 0 0,1 ${x1},${y1} A ${rx},${ry} 0 0,1 ${x0},${y0} Z`;
  }
  const petals = [
    { name:"Protein",       type:"treat",   val:+child.Received_Protein_Shake },
    { name:"Deworming",     type:"treat",   val:+child.Received_Deworming },
    { name:"Blood test",    type:"treat",   val:+child.Received_Blood_Test },
    { name:"Anemia",        type:"outcome", val:+child.AnemiaCured },
    { name:"Micronutrient", type:"outcome", val:+child.MicroNCured }
  ];
  const petalAngles = [-45, 0, 45, 90, 270];
  const OUTWARD_PAD = 6;

  petals.forEach((p,i)=>{
    const filled = (p.type==="treat"  && p.val===1) || (p.type==="outcome" && p.val===-1);
    const lenScale   = (i>=3) ? 0.80 : 1.00;  // shorter
    const widthScale = (i>=3) ? 0.65 : 1.00;  // narrower
    const baseLen = 24 * lenScale;
    const len     = Math.max(baseLen, r + OUTWARD_PAD);
    const width   = 12  * widthScale;

    head.append("path")
      .attr("d", lensPathOut(len,width,0,0))
      .attr("class", filled ? "petal filled" : "petal hollow")
      .attr("transform", `rotate(${petalAngles[i]},0,0)`)
      .on("mouseover",(e)=>{
        const txt = (p.type==="treat")
          ? `<b>${p.name}</b>: ${p.val ? "Received ✅" : "Not received"}`
          : `<b>${p.name}</b>: ${p.val===-1 ? "Improved/Cured ✅" : p.val===0 ? "Never had" : "Got during treatment ⚠️"}`
        tip.show(txt, e);
      })
      .on("mouseout", tip.hide);
  });

  return root;
}
