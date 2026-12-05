// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Deflate's preset dictionary for share links (share.ts): packed JSON of the
 * kinds of page students make, every app, the most common last, where it's
 * cheapest to point back to. A document then only pays for what's its own.
 *
 * FROZEN. Changing one byte breaks every link already shared (share.test.ts
 * holds one to catch that). A better dictionary needs a new link prefix,
 * with this one kept for reading the old links.
 */
import { strToU8 } from "fflate";

export const DICTIONARY = strToU8(
  "{\"kind\":\"python\",\"id\":9,\"problem\":1,\"file\":\"program.py\",\"source\":\"from math import *\\nfrom ti_draw i" +
  "mport *\\nfrom ti_system import *\\nimport random\\n\\ndef f(x):\\n  return x**2\\n\\nfor i in range(10):\\n" +
  "  print(i)\\nwhile True:\\n  if x>0:\\n    print(\\\"\\\")\\n  else:\\n    break\\nn=int(input(\\\"n= \\\"))\\n\"}{\"" +
  "kind\":\"pyshell\",\"id\":9,\"problem\":1,\"lines\":[{\"kind\":\"in\",\"text\":\">>>\"},{\"kind\":\"out\",\"text\":\"\"},{\"ki" +
  "nd\":\"err\",\"text\":\"Traceback (most recent call last):\"}],\"input\":\"\"}{\"kind\":\"geometry\",\"id\":9,\"proble" +
  "m\":1,\"objects\":[{\"id\":\"A\",\"kind\":\"point\",\"x\":1.5,\"y\":2,\"label\":\"A\"},{\"id\":\"B\",\"kind\":\"point\",\"x\":-3," +
  "\"y\":0.5,\"label\":\"B\"},{\"id\":\"C\",\"kind\":\"point\",\"x\":2,\"y\":-1,\"label\":\"C\"},{\"id\":\"s1\",\"kind\":\"segment\"," +
  "\"a\":\"A\",\"b\":\"B\"},{\"id\":\"l1\",\"kind\":\"line\",\"a\":\"B\",\"b\":\"C\"},{\"id\":\"c1\",\"kind\":\"circle\",\"centre\":\"A\",\"" +
  "through\":\"B\"},{\"id\":\"p1\",\"kind\":\"polygon\",\"pts\":[\"'A\",\"'B\",\"'C\"]},{\"id\":\"D\",\"kind\":\"midpoint\",\"of\":[" +
  "\"'A\",\"'B\"],\"label\":\"D\"},{\"id\":\"m1\",\"kind\":\"measure\",\"what\":\"length\",\"of\":[\"'s1\"],\"store\":\"len\"},{\"id" +
  "\":\"m2\",\"kind\":\"measure\",\"what\":\"angle\",\"of\":[\"'A\",\"'B\",\"'C\"]},{\"id\":\"m3\",\"kind\":\"measure\",\"what\":\"ar" +
  "ea\",\"of\":[\"'c1\"]}],\"view\":{\"cx\":0,\"cy\":0,\"scale\":1},\"axes\":true}{\"kind\":\"notes\",\"id\":9,\"problem\":1,\"" +
  "paras\":[[\"'Question 1\"],[{\"text\":\"Answer\",\"b\":true},\"': \",{\"math\":\"solve(x^2=4,x)\",\"out\":\"x=-2 or x=" +
  "2\"}],[{\"math\":\"f(2)\",\"out\":\"4\"}]]}{\"kind\":\"datastats\",\"id\":9,\"problem\":1,\"plot\":\"histogram\",\"x\":\"dat" +
  "a\",\"bins\":{\"width\":1,\"start\":0}}{\"kind\":\"datastats\",\"id\":9,\"problem\":1,\"plot\":\"box\",\"x\":\"a\"}{\"kind\":" +
  "\"datastats\",\"id\":9,\"problem\":1,\"plot\":\"scatter\",\"x\":\"x\",\"y\":\"y\",\"regression\":\"LinRegMx\",\"movable\":{\"" +
  "m\":1,\"b\":0},\"functions\":[\"'x\"],\"values\":[\"'mean(x)\"]}{\"kind\":\"graphs\",\"id\":9,\"problem\":1,\"functions\"" +
  ":[{\"n\":1,\"text\":\"x^2\",\"row\":[\"x\",{\"t\":\"sup\",\"exp\":[\"2\"]}]},{\"n\":2,\"text\":\"sin(x)\",\"row\":[\"sin\",{\"t\":" +
  "\"group\",\"open\":\"(\",\"arg\":[\"x\"]}]},{\"n\":3,\"text\":\"2*x+1\",\"row\":[\"2*x+1\"],\"hidden\":true,\"attrs\":{\"colo" +
  "ur\":\"red\"}}],\"window\":{\"xmin\":-10,\"xmax\":10,\"ymin\":-6.666666666666667,\"ymax\":6.666666666666667,\"xscl" +
  "\":1,\"yscl\":1},\"editing\":2,\"edit\":{\"row\":[],\"cursor\":{\"path\":[],\"index\":0}},\"tool\":null,\"marks\":[{\"ki" +
  "nd\":\"point\",\"fn\":1,\"x\":0,\"y\":0}],\"table\":false,\"grid\":\"none\",\"axes\":true,\"relations\":[{\"n\":1,\"text\":" +
  "\"x^2+y^2=4\",\"row\":[\"x\",{\"t\":\"sup\",\"exp\":[\"2\"]},\"+y\",{\"t\":\"sup\",\"exp\":[\"2\"]},\"=4\"],\"op\":\"=\"}],\"slider" +
  "s\":[{\"name\":\"a\",\"value\":1,\"min\":0,\"max\":10,\"step\":\"auto\"}]}{\"kind\":\"lists\",\"id\":9,\"problem\":1,\"cols\"" +
  ":[{\"cells\":[\"'1\",\"'2\",\"'3\",\"'4\",\"'5\",\"'6\",\"'7\",\"'8\",\"'9\",\"'10\"],\"name\":\"x\",\"values\":[\"'1\",\"'2\",\"'3\"," +
  "\"'4\",\"'5\",\"'6\",\"'7\",\"'8\",\"'9\",\"'10\"]},{\"cells\":[\"'2.5\",\"'3.1\",\"'4.7\",\"'0.5\"],\"name\":\"y\",\"values\":[\"'" +
  "2.5\",\"'3.1\",\"'4.7\",\"'0.5\"]},{\"cells\":[],\"name\":\"z\",\"values\":[\"'1\",\"'4\",\"'9\",\"'16\",\"'25\"],\"formula\":\"" +
  "=x^(2)\"},{\"cells\":[\"'=a1+b1\"],\"values\":[\"'3\"]}],\"sel\":{\"row\":2,\"col\":0},\"edit\":null}{\"kind\":\"calcula" +
  "tor\",\"id\":1,\"problem\":1,\"history\":[{\"id\":1,\"input\":[\"factor\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[\"x\",{\"t\"" +
  ":\"sup\",\"exp\":[\"2\"]},\"-5*x+6\"]}],\"inputText\":\"factor(x^2-5*x+6)\",\"output\":[{\"t\":\"group\",\"open\":\"(\",\"a" +
  "rg\":[\"x-3\"]},\"*\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[\"x-2\"]}],\"outputText\":\"(x-3)*(x-2)\"},{\"id\":2,\"input\"" +
  ":[\"expand\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[{\"t\":\"group\",\"open\":\"(\",\"arg\":[\"x+1\"]},{\"t\":\"sup\",\"exp\":[\"" +
  "3\"]}]}],\"inputText\":\"expand((x+1)^3)\",\"output\":[\"x\",{\"t\":\"sup\",\"exp\":[\"3\"]},\"+3*x\",{\"t\":\"sup\",\"exp\":" +
  "[\"2\"]},\"+3*x+1\"],\"outputText\":\"x^3+3*x^2+3*x+1\"},{\"id\":3,\"input\":[{\"t\":\"frac\",\"num\":[\"d\"],\"den\":[\"dx" +
  "\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[\"x\",{\"t\":\"sup\",\"exp\":[\"3\"]}]}]}],\"inputText\":\"d/dx(x^3)\",\"output\":[" +
  "\"3*x\",{\"t\":\"sup\",\"exp\":[\"2\"]}],\"outputText\":\"3*x^2\"},{\"id\":4,\"input\":[{\"t\":\"integral\",\"body\":[\"x\",{\"" +
  "t\":\"sup\",\"exp\":[\"2\"]}],\"v\":[\"x\"],\"lo\":[\"0\"],\"hi\":[\"1\"]}],\"inputText\":\"∫(x^2,x,0,1)\",\"output\":[{\"t\":\"" +
  "frac\",\"num\":[\"1\"],\"den\":[\"3\"]}],\"outputText\":\"1/3\"},{\"id\":5,\"input\":[{\"t\":\"sqrt\",\"arg\":[\"2\"]}],\"inpu" +
  "tText\":\"√(2)\",\"output\":[{\"t\":\"sqrt\",\"arg\":[\"2\"]}],\"outputText\":\"√(2)\"},{\"id\":6,\"input\":[\"nSolve\",{\"t" +
  "\":\"group\",\"open\":\"(\",\"arg\":[\"x\",{\"t\":\"sup\",\"exp\":[\"3\"]},\"=x+1,x\"]}],\"inputText\":\"nSolve(x^3=x+1,x)\"," +
  "\"outputText\":\"1.32472\"},{\"id\":7,\"input\":[\"zeros\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[\"x\",{\"t\":\"sup\",\"exp\"" +
  ":[\"2\"]},\"-4,x\"]}],\"inputText\":\"zeros(x^2-4,x)\",\"output\":[{\"t\":\"group\",\"open\":\"{\",\"arg\":[\"-2,2\"]}],\"o" +
  "utputText\":\"{-2,2}\"},{\"id\":8,\"input\":[\"Define f\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[\"x\"]},\"=x\",{\"t\":\"sup" +
  "\",\"exp\":[\"2\"]},\"+3*x\"],\"inputText\":\"Define f(x)=x^2+3*x\",\"output\":[\"done\"],\"outputText\":\"Done\"},{\"id" +
  "\":9,\"input\":[\"f\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[\"2\"]}],\"inputText\":\"f(2)\",\"outputText\":\"10\"},{\"id\":1" +
  "0,\"input\":[\"sin\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[{\"t\":\"frac\",\"num\":[\"π\"],\"den\":[\"6\"]}]}],\"inputText\":" +
  "\"sin(π/6)\",\"output\":[{\"t\":\"frac\",\"num\":[\"1\"],\"den\":[\"2\"]}],\"outputText\":\"1/2\"},{\"id\":11,\"input\":[\"ap" +
  "prox\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[{\"t\":\"frac\",\"num\":[\"1\"],\"den\":[\"3\"]}]}],\"inputText\":\"approx(1/3" +
  ")\",\"outputText\":\"0.333333\"},{\"id\":12,\"input\":[\"ln\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[\"e\",{\"t\":\"sup\",\"ex" +
  "p\":[\"2\"]}]}],\"inputText\":\"ln(e^2)\",\"outputText\":\"2\"},{\"id\":13,\"inputText\":\"a:=5\",\"outputText\":\"5\"},{" +
  "\"id\":14,\"input\":[\"solve\",{\"t\":\"group\",\"open\":\"(\",\"arg\":[\"x\",{\"t\":\"sup\",\"exp\":[\"2\"]},\"=4,x\"]}],\"input" +
  "Text\":\"solve(x^2=4,x)\",\"outputText\":\"x=-2 or x=2\"},{\"id\":15,\"inputText\":\"1+1\",\"outputText\":\"2\"}],\"ed" +
  "it\":{\"row\":[],\"cursor\":{\"path\":[],\"index\":0}},\"sel\":null}{\"kind\":\"graphs\",\"kind\":\"lists\",\"kind\":\"dat" +
  "astats\",\"plot\":\"scatter\",\"x\":\"\",\"y\":\"\"}{\"settings\":{\"angle\":\"rad\",\"mode\":\"auto\",\"digits\":6,\"complex\"" +
  ":\"real\"},\"definitions\":[\"'f(x):=x^2\",\"'a:=5\",\"'x:=[1,2,3]\"]}{\"doc\":{\"title\":\"Untitled\",\"pages\":[{\"ki" +
  "nd\":\"calculator\",\"id\":3,\"problem\":1,\"history\":[],\"edit\":{\"row\":[],\"cursor\":{\"path\":[],\"index\":0}},\"s" +
  "el\":null}],\"active\":0\"history\":[{\"id\":1,\"inputText\":\"\",\"outputText\":\"\"}],\"edit\":{\"row\":[],\"cursor\":{" +
  "\"path\":[],\"index\":0}},\"sel\":null},{\"kind\":\"lists\",\"id\":2,\"problem\":1,\"cols\":[{\"cells\":[],\"name\":\"\",\"" +
  "values\":[]}],\"sel\":{\"row\":2,\"col\":0},\"edit\":null},{\"kind\":\"datastats\",\"id\":3,\"problem\":1,\"plot\":\"sca" +
  "tter\",\"x\":\"\",\"y\":\"\"}],\"active\":0},\"settings\":{\"angle\":\"rad\",\"mode\":\"auto\",\"digits\":6,\"complex\":\"real" +
  "\"},\"definitions\":[]}",
);
