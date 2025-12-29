// --- put BOTH helpers near the very top of main.js (outside d3.csv) ---

// Gray arrow for ring leader lines
function ensureArrowMarker(svg){
  if (!svg.select("marker#arrow").empty()) return;
  const defs = svg.append("defs");
  defs.append("marker")
    .attr("id", "arrow")
    .attr("viewBox", "0 -5 10 10")
    .attr("refX", 8).attr("refY", 0)
    .attr("markerWidth", 6).attr("markerHeight", 6)
    .attr("orient", "auto")
    .append("path")
    .attr("d", "M0,-5 L10,0 L0,5")
    .attr("fill", "#333");
}

// Red arrow for legend callouts
function ensureLegendArrowMarker(svg){
  if (!svg.select("marker#arrow-red").empty()) return;
  const defs = svg.append("defs");
  defs.append("marker")
    .attr("id", "arrow-red")
    .attr("viewBox", "0 -5 10 10")
    .attr("refX", 20).attr("refY", 0)
    .attr("markerWidth", 7).attr("markerHeight", 7)
    .attr("orient", "auto")
    .append("path")
    .attr("d", "M0,-5 L10,0 L0,5")
    .attr("fill", "#e43131");
}


d3.csv("Sample Impact Data.csv").then(data => {
  // Coerce numerics (adapt headers if needed)
  data.forEach(d=>{
    d.WeightChange = +d["Weight Change"] ?? +d.WeightChange ?? 0;
    d.Parent_Satisfaction_Score = +d["Parent_Satisfaction_Score"] ?? +d.Parent_Satisfaction_Score ?? 0;
    d.Received_Protein_Shake = +d["Received_Protein_Shake"] ?? +d.Received_Protein_Shake ?? 0;
    d.Received_Deworming = +d["Received_Deworming"] ?? +d.Received_Deworming ?? 0;
    d.Received_Blood_Test = +d["Received_Blood_Test"] ?? +d.Received_Blood_Test ?? 0;
    d.AnemiaCured = +d["Anemia Cured (-)"] ?? +d.AnemiaCured ?? 0;
    d.MicroNCured = +d["MicroN Def. Cured (-)"] ?? +d.MicroNCured ?? 0;
    d.Followup_Visits_Attended = +d["Followup_Visits_Attended"] ?? +d.Followup_Visits_Attended ?? 0;
  });
  
const tip = {
  show(html, e){
    const padX = 18;   // horizontal gap from cursor
    const padY = 8;    // slight vertical offset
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


  const svg = d3.select("#chart");
  // Add arrowheads once (rings + legend)
ensureArrowMarker(svg);        // (you added this earlier)
ensureLegendArrowMarker(svg);  // << add this line right after the one above

  const tooltip = d3.select("#tooltip");

  const scoreDomain = d3.extent(data, d => +d.Parent_Satisfaction_Score || 0);
  const weightDomain= d3.extent(data, d => Math.max(0, +d.WeightChange || 0));

  // Fixed stem
  const STEM_LEN = 760;

  const scales = {
    scoreR:  d3.scaleLinear().domain(scoreDomain).range([5, 50]).nice().clamp(true),
    blockH:  d3.scaleLinear().domain([0, Math.max(3, weightDomain[1] || 0)]).range([18, 400]).clamp(true)
  };

  // Radius to outer edge of satisfaction circle for each child
  const radii = data.map(d => {
    const block = scales.blockH(Math.max(0, +d.WeightChange || 0));
    const r     = scales.scoreR(+d.Parent_Satisfaction_Score || 0);
    return block + STEM_LEN + 2 * r;
  });

  const R = d3.max(radii) + 80; // base radius + margin

  // === Give the legend its own horizontal lane (≈ 1/4 of canvas height) ===
  const BASEW = 360, BASEH = 280;                         // legend's design size (from addLegend)
  const legendScale  = (0.25 * (2*R)) / BASEH;            // 25% of canvas height
  const legendWidth  = BASEW * legendScale;
  const EXTRA_RIGHT  = legendWidth + 48;                  // space to the right for legend + margin

  // Expand the viewBox width to the right so legend never overlaps the chart
  svg.attr("viewBox", `${-R} ${-R} ${2*R + EXTRA_RIGHT} ${2*R}`);

  // Title
  svg.append("text")
     .attr("class","title")
     .attr("x", 0).attr("y", -R + 36)
     .text("Flower Radial Chart");

  // Chart root (keep centered)
  const g = svg.append("g");

  // --- Arrowhead for ring leader lines (add once) ---
const defs = svg.append("defs");
defs.append("marker")
  .attr("id", "arrow")
  .attr("viewBox", "0 -5 10 10")
  .attr("refX", 8)     // tip position
  .attr("refY", 0)
  .attr("markerWidth", 6)
  .attr("markerHeight", 6)
  .attr("orient", "auto")
  .append("path")
  .attr("d", "M0,-5 L10,0 L0,5")
  .attr("fill", "#333");


  // Baseline rings
  addBaselineRings(g, data, scales, STEM_LEN);

  // Legend positioned OUTSIDE the chart, to the right
  addLegend(svg, R, { legendScale, legendWidth });

  // === Reverse direction: mirror each spoke vertically ===
  // DIR = -1 flips the flower so circle/petals/buds/stem appear in the opposite direction
  const DIR = -1;

  // Radial layout
  const n = data.length;
  const angleStep = 360 / n;

  data.forEach((child,i)=>{
    const angle = i * angleStep;

    // Rotate to its angle, then mirror on Y (scaleY = DIR)
    const spoke = g.append("g")
      .attr("transform", `rotate(${angle}) scale(1, ${DIR})`);

    const flower = drawFlower(spoke, child, tooltip, {
      scoreR: scales.scoreR,
      blockScale: scales.blockH,
      stemLen: () => STEM_LEN
    });

    flower
      .on("mouseenter", function(){
        d3.selectAll(".flower").classed("dim", true).classed("highlight", false);
        d3.select(this).classed("dim", false).classed("highlight", true);
      })
      .on("mouseleave", function(){
        d3.selectAll(".flower").classed("dim", false).classed("highlight", false);
      });
  });
});

/* ---------------- Baseline Rings (outside labels + arrows)
   - All / Girls / Boys: radius = median of FINAL outer radius (as before)
     • Label shows: weight median & score median
   - NEW Brown ring: WEIGHT-ONLY median, drawn near the blocks region
     • radius = blockH(median(weightChange)) + small pad
     • Label shows: weight median only
----------------------------------------------------------------------- */
function addBaselineRings(svgRoot, data, scales, STEM_LEN){
  // gender classifier
  const genderOf = d => {
    const s = (d.Gender ?? d.gender ?? d["Gender of kids"] ?? "").toString().toLowerCase();
    if (["female","f","girl","girls"].includes(s)) return "female";
    if (["male","m","boy","boys"].includes(s)) return "male";
    return "unknown";
  };

  // groups
  const groups = {
    all:   data,
    girls: data.filter(d => genderOf(d)==="female"),
    boys:  data.filter(d => genderOf(d)==="male")
  };

  // final outer radius (center -> outer edge of satisfaction circle)
  const finalR = d => {
    const block = scales.blockH(Math.max(0, +d.WeightChange || 0));
    const r     = scales.scoreR(+d.Parent_Satisfaction_Score || 0);
    return block + STEM_LEN + 2 * r;
  };

  // style defs
  const defs = [
    { key:"all",   color:"#111",    dash:"12 9", labelPrefix:"Baseline (All)",   strokeWidth:4.0 },
    { key:"girls", color:"#ff4d6d", dash:"12 9", labelPrefix:"Baseline (Girls)", strokeWidth:4.0 },
    { key:"boys",  color:"#6a0dad", dash:"12 9", labelPrefix:"Baseline (Boys)",  strokeWidth:4.0 }
  ];

  // build 3 group baselines (median of final radii)
  const rings = defs.map(def => {
    const arr = groups[def.key];
    if (!arr.length) return null;
    const rMedFinal = d3.median(arr, finalR);
    const mw = d3.median(arr, d => Math.max(0, +d.WeightChange || 0));
    const ms = d3.median(arr, d => +d.Parent_Satisfaction_Score || 0);
    return { ...def, r: rMedFinal, mw, ms, labelText: `${def.labelPrefix}: weight ${mw.toFixed(1)}, score ${ms.toFixed(1)}` };
  }).filter(Boolean);

  // ---- 4th ring: WEIGHT-ONLY median (small, near blocks) ----
  const medWeightAll = d3.median(data, d => Math.max(0, +d.WeightChange || 0)) || 0;
  const WEIGHT_RING_PAD = 6; // a tiny pad so it sits just beyond block tips
  const rWeightOnly = scales.blockH(medWeightAll) + WEIGHT_RING_PAD;

  rings.push({
    key: "weightOnly",
    color: "#8b5e3c",        // brown
    dash: "8 6",
    labelPrefix: "Baseline (Weight median)",
    strokeWidth: 4.0,
    r: rWeightOnly,
    mw: medWeightAll,
    ms: null,
    labelText: `Baseline (Weight median): weight ${medWeightAll.toFixed(1)}`
  });

  // sort by radius and spread so arcs don’t touch
  rings.sort((a,b)=>a.r - b.r);
  const RING_SPREAD = 24;                       // px separation between adjacent rings
  rings.forEach((d,i)=> d.rAdj = d.r + (i - (rings.length-1)/2) * RING_SPREAD);

  // draw rings
  const ringG = svgRoot.append("g").attr("class","rings");
  rings.forEach(d=>{
    ringG.append("circle")
      .attr("r", d.rAdj)
      .attr("fill","none")
      .attr("stroke", d.color)
      .attr("stroke-width", d.strokeWidth)
      .attr("stroke-dasharray", d.dash);
  });

  // --- outside labels with arrow leaders ---
  const outerR = d3.max(rings, d=>d.rAdj);
  const LABEL_RADIUS = outerR + 42;             // how far labels sit outside
  const ANGLES = [-55, -12, 18, 55];            // label angles (deg) for All / Girls / Boys / Weight
  const LABEL_OFFSET = 8;

  const labelG = svgRoot.append("g").attr("class","ring-labels");
  rings.forEach((d,i)=>{
    const theta = (ANGLES[i] ?? (i*20-20)) * Math.PI/180;
    // anchor point on ring
    const x0 = Math.cos(theta) * d.rAdj;
    const y0 = Math.sin(theta) * d.rAdj;
    // label position
    const x1 = Math.cos(theta) * LABEL_RADIUS;
    const y1 = Math.sin(theta) * LABEL_RADIUS;

    // leader line + arrow
    labelG.append("line")
      .attr("x1", x0).attr("y1", y0)
      .attr("x2", x1).attr("y2", y1)
      .attr("stroke", d.color)
      .attr("stroke-width", 1.8)
      .attr("marker-end", "url(#arrow)");

    // text
    const anchor = Math.cos(theta) >= 0 ? "start" : "end";
    const tx = x1 + (anchor === "start" ? LABEL_OFFSET : -LABEL_OFFSET);
    const ty = y1;
    labelG.append("text")
      .attr("class","ring-label")
      .attr("text-anchor", anchor)
      .style("fill", d.color)
      .attr("x", tx).attr("y", ty)
      .text(d.labelText);
  });
}



/* ---------------- Legend (lowered so "Legend" isn't clipped)
   - Horizontal red arrows from section titles to the demo flower
   - Extra bullets (e.g., "larger circles → higher scores", "filled → received")
   - Section titles in bold
--------------------------------------------------------------------- */
function addLegend(svg, R, opts){
  const scale = opts?.legendScale ?? 1;

  // Place legend to the RIGHT and a bit LOWER so the title isn't blocked
  const x = R + 44;        // right of main chart
  const y = -R + 160;      // lowered (increase if you still want it lower)

  const L = svg.append("g")
    .attr("class","legend")
    .attr("transform", `translate(${x},${y}) scale(${scale})`);

  // --- Demo flower geometry ---
  const STEM_LEN = 160;
  const BLOCK_W  = 20, BLOCK_H = 88;
  const r = 56;

  // Anchor (Point A at 0,0); used for arrow targeting
  const originX = 60, originY = 110;
  const demo = L.append("g").attr("transform", `translate(${originX},${originY})`);

  // Circle (light grey), tangent at Point A
  demo.append("circle")
      .attr("cx", 0).attr("cy", -r).attr("r", r)
      .attr("fill", "#efefef")
      .attr("stroke", "#d6d6d6").attr("stroke-width", 2);

  // Red Point A
  demo.append("circle").attr("cx",0).attr("cy",0).attr("r",3.2).attr("fill","#c61b1b");

  // Petals outside the circle: top 3 hollow; bottom 2 smaller & filled light grey
  const petalPath = (len, width)=>`M0,0 A${width},${len/1.6} 0 0,1 0,${len} A${width},${len/1.6} 0 0,1 0,0 Z`;
  const angles = [135, 180, 225, 90, 270];
  const lenScale   = [1, 1, 1, 0.70, 0.70];
  const widthScale = [1, 1, 1, 0.55, 0.55];

  angles.forEach((ang,i)=>{
    const len = 44 * lenScale[i];
    const wd  = 16 * widthScale[i];
    demo.append("path")
        .attr("d", petalPath(Math.max(len, r + 6), wd))
        .attr("transform", `rotate(${ang})`)
        .attr("fill", i>=3 ? "#e9e9e9" : "none")
        .attr("stroke", "#111").attr("stroke-width", 1.2);
  });

  // Stem
  demo.append("line")
      .attr("x1",0).attr("y1",0).attr("x2",0).attr("y2",STEM_LEN)
      .attr("stroke","#111").attr("stroke-width",1.2);

  // Buds mid-stem
  const budY = STEM_LEN * 0.45;
  const buds = [[-26, budY+58], [0, budY+62], [26, budY+58]];
  demo.append("line").attr("x1",0).attr("y1",budY).attr("x2",-26).attr("y2",budY+58).attr("stroke","#111");
  demo.append("line").attr("x1",0).attr("y1",budY).attr("x2",0).attr("y2",budY+62).attr("stroke","#111");
  demo.append("line").attr("x1",0).attr("y1",budY).attr("x2",+26).attr("y2",budY+58).attr("stroke","#111");
  demo.selectAll(".bud").data(buds).enter()
      .append("circle")
      .attr("cx", d=>d[0]).attr("cy", d=>d[1]).attr("r",6)
      .attr("fill","#fff").attr("stroke","#111").attr("stroke-width",1.1);

  // Base block
  demo.append("rect")
      .attr("x", -BLOCK_W/2).attr("y", STEM_LEN -2)
      .attr("width", BLOCK_W).attr("height", BLOCK_H)
      .attr("fill", "#d9d9d9").attr("stroke", "#9a9a9a").attr("stroke-width", 1);

  // ---- Right-side text + bullets + HORIZONTAL ARROWS ----
  const textX = 220; let ty = -8;

  L.append("text").attr("class","legend-title")
    .attr("x",0).attr("y",-30).text("Legend");

  // helper: horizontal red arrow from section header to flower area
  function arrowHoriz(yHeader, xEnd){
    const xStart = textX - 14;       // a bit left of the header text
    const y = yHeader - 8;           // slight offset so the line hits the mid of the header
    L.append("line")
      .attr("x1", xStart).attr("y1", y)
      .attr("x2", xEnd).attr("y2", y)
      .attr("stroke", "#e43131").attr("stroke-width", 1.8)
      .attr("marker-end", "url(#arrow-red)");
  }

  // ---- Circle (bold title) ----
  const yCircleHdr = (ty+=14);
  L.append("text").attr("x",textX).attr("y",yCircleHdr)
    .style("font-weight",700).text("Circle");
  L.append("text").attr("class","legend-bullet").attr("x",textX).attr("y",(ty+=18))
    .text("Parents’ Satisfaction Score");
  L.append("text").attr("class","legend-bullet").attr("x",textX).attr("y",(ty+=18))
    .text("larger circles → higher scores");
  // horizontal arrow pointing left toward upper-left of the circle
  arrowHoriz(yCircleHdr, originX - r*0.6);

  // ---- 3 Petals (bold title) ----
  const yPetals3Hdr = (ty+=28);
  L.append("text").attr("x",textX).attr("y",yPetals3Hdr)
    .style("font-weight",700).text("3 Petals");
  ["Received Protein Shake","Received Deworming","Received Blood Test"].forEach(s=>{
    L.append("text").attr("class","legend-bullet").attr("x",textX).attr("y",(ty+=18)).text(`• ${s}`);
  });
  L.append("text").attr("class","legend-bullet").attr("x",textX).attr("y",(ty+=18))
    .text("filled → received");
  // horizontal arrow to the petal area
  arrowHoriz(yPetals3Hdr, originX + 10);

  // ---- 2 Petals (bold title) ----
  const yPetals2Hdr = (ty+=28);
  L.append("text").attr("x",textX).attr("y",yPetals2Hdr)
    .style("font-weight",700).text("2 Petals");
  ["Anemia","Micronutrient Deficiency"].forEach(s=>{
    L.append("text").attr("class","legend-bullet").attr("x",textX).attr("y",(ty+=18)).text(`• ${s}`);
  });
  L.append("text").attr("class","legend-bullet").attr("x",textX).attr("y",(ty+=18))
    .text("filled → received");
  // horizontal arrow to the petal intersection (Point A)
  arrowHoriz(yPetals2Hdr, originX - 8);

  // ---- 3 Buds (bold title) ----
  const yBudsHdr = (ty+=28);
  L.append("text").attr("x",textX).attr("y",yBudsHdr)
    .style("font-weight",700).text("3 Buds");
  L.append("text").attr("class","legend-bullet").attr("x",textX).attr("y",(ty+=18))
    .text("No. of Follow-up Attended (0–3)");
  L.append("text").attr("class","legend-bullet").attr("x",textX).attr("y",(ty+=18))
    .text("filled → received");
  // horizontal arrow to mid-stem buds (rough x near stem)
  arrowHoriz(yBudsHdr, originX - 6);

  // ---- Stem (bold title) ----
  const yStemHdr = (ty+=28);
  L.append("text").attr("x",textX).attr("y",yStemHdr)
    .style("font-weight",700).text("Stem");
  L.append("text").attr("class","legend-bullet").attr("x",textX).attr("y",(ty+=18))
    .text("Length representing the change of Weight");
  // horizontal arrow to the base block
  arrowHoriz(yStemHdr, originX - 6);
}

