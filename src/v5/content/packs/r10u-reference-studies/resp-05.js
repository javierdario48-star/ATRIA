// Extracted study definitions from R10U (SHA-256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
export default {
  "id": "RESP-05",
  "studies": [
    {
      "aliases": [
        "angio tc pulmonar",
        "angiotc pulmonar",
        "angio tomografia pulmonar",
        "angio-tc de torax"
      ],
      "delay": 12,
      "id": "g_resp05_ctpa",
      "label": "Angio-TC pulmonar",
      "result": "Defectos de llenado segmentarios bilaterales compatibles con TEP agudo; relaciónVD/VI0,85, sin signos de sobrecarga derecha.",
      "type": "imaging",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "hemograma",
        "coagulograma",
        "funcion renal",
        "creatinina"
      ],
      "delay": 8,
      "id": "g_resp05_labs",
      "label": "Hemograma, coagulación y función renal",
      "result": "Hb13,5g/dl, plaquetas238.000/µl, INR1,0, TTPa normal, creatinina0,8mg/dl; aclaramiento de creatinina>60ml/min.",
      "type": "lab",
      "v2ProtocolContext": true,
      "routinePanelKey": "g_resp05_labs"
    },
    {
      "aliases": [
        "troponina",
        "bnp",
        "biomarcadores cardiacos"
      ],
      "delay": 8,
      "id": "g_resp05_troponin",
      "label": "Troponina y BNP",
      "result": "Troponina de alta sensibilidad y BNP dentro de límites normales.",
      "type": "lab",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "ecg",
        "electrocardiograma"
      ],
      "delay": 5,
      "id": "g_resp05_ecg",
      "label": "Electrocardiograma",
      "result": "Taquicardia sinusal, sin isquemia aguda.",
      "type": "procedure",
      "protocolKey": "ecg",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "doppler venoso",
        "ecodoppler de miembros inferiores",
        "eco doppler venoso"
      ],
      "delay": 10,
      "id": "g_resp05_doppler",
      "label": "Eco-Doppler venoso de miembros inferiores",
      "result": "Trombosis venosa poplítea izquierda no compresible.",
      "type": "imaging",
      "protocolKey": "leg_doppler",
      "v2ProtocolContext": true
    },
    {
      "id": "inr",
      "label": "INR",
      "aliases": [
        "inr",
        "razon internacional normalizada"
      ],
      "type": "lab",
      "delay": 8,
      "result": "INR 1,0.",
      "exactComponent": true,
      "protocolKey": "inr",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "coagulograma",
      "label": "Coagulograma",
      "aliases": [
        "coagulograma",
        "coagulograma urgente",
        "coagulograma urgente e inr",
        "coagulacion"
      ],
      "type": "lab",
      "delay": 8,
      "result": "INR 1; TTPa 30 s.",
      "exactComponent": true,
      "protocolKey": "coag",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_resp05_ddimer",
      "label": "Dímero D",
      "aliases": [
        "dimero d",
        "d dimero",
        "d-dimero",
        "dimero"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Dímero D 1.850 µg/L FEU, elevado. No confirma por sí solo TEP ni sustituye la angio-TC cuando la probabilidad pretest es alta.",
      "protocolKey": "ddimer",
      "v2ProtocolContext": true
    },
    {
      "id": "creatinina",
      "label": "Creatinina sérica",
      "aliases": [
        "creatinina",
        "creatininemia"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Creatinina 0,8 mg/dL.",
      "exactComponent": true,
      "protocolKey": "creatinine",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_05_hemograma",
      "componentId": "hemograma",
      "parentStudyId": "g_resp05_labs",
      "label": "Hemograma",
      "aliases": [
        "hemograma",
        "hemograma completo",
        "biometría hemática",
        "cbc"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Hemoglobina 13,5 g/dL; hematocrito 40%; VCM 90 fL; leucocitos 10.200/µL; neutrófilos 71% (7.242/µL); plaquetas 238.000/µL.",
      "exactComponent": true,
      "protocolKey": "cbc",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_05_hemoglobina",
      "componentId": "hemoglobina",
      "parentStudyId": "g_resp05_labs",
      "label": "Hemoglobina",
      "aliases": [
        "hemoglobina",
        "hb"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Hemoglobina 13,5 g/dL.",
      "exactComponent": true,
      "protocolKey": "hb",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_05_plaquetas",
      "componentId": "plaquetas",
      "parentStudyId": "g_resp05_labs",
      "label": "Recuento de plaquetas",
      "aliases": [
        "plaquetas",
        "recuento de plaquetas",
        "recuento plaquetario"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Plaquetas 238.000/µL.",
      "exactComponent": true,
      "protocolKey": "platelets",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_05_ttp_a",
      "componentId": "ttp_a",
      "parentStudyId": "g_resp05_labs",
      "label": "TTPa",
      "aliases": [
        "ttpa",
        "aptt",
        "tiempo de tromboplastina parcial activada"
      ],
      "type": "lab",
      "delay": 8,
      "result": "TTPa normal (sin cifra cuantificada). Resultado basal documentado. Los demás parámetros no están cuantificados; no presupone normalidad ni una nueva medición evolutiva.",
      "exactComponent": true,
      "protocolKey": "aptt",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_05_renal",
      "componentId": "renal",
      "parentStudyId": "g_resp05_labs",
      "label": "Función renal",
      "aliases": [
        "función renal",
        "perfil renal"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Urea 31 mg/dL; creatinina 0,8 mg/dL.",
      "exactComponent": true,
      "protocolKey": "renal",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_05_bnp",
      "componentId": "bnp",
      "parentStudyId": "g_resp05_troponin",
      "label": "BNP",
      "aliases": [
        "bnp",
        "péptido natriurético tipo b"
      ],
      "type": "lab",
      "delay": 8,
      "result": "BNP dentro de límites normales (sin cifra cuantificada). Resultado basal documentado. Los demás parámetros no están cuantificados; no presupone normalidad ni una nueva medición evolutiva.",
      "exactComponent": true,
      "protocolKey": "bnp",
      "v2ProtocolContext": true
    },
    {
      "id": "g_r9_resp_05_troponina",
      "componentId": "troponina",
      "parentStudyId": "g_resp05_troponin",
      "label": "Troponina cardíaca",
      "aliases": [
        "troponina",
        "troponina cardíaca"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Troponina de alta sensibilidad dentro de límites normales (sin cifra ni ensayo cuantificado). Resultado basal documentado. Los demás parámetros no están cuantificados; no presupone normalidad ni una nueva medición evolutiva.",
      "exactComponent": true,
      "v2ProtocolContext": true
    },
    {
      "id": "g_v2_cxr_resp_05",
      "protocolKey": "cxr",
      "label": "Radiografía de tórax",
      "aliases": [
        "radiografía de tórax",
        "radiografía torácica",
        "radiografía tórax",
        "rx tórax",
        "rx de tórax",
        "placa de tórax"
      ],
      "type": "imaging",
      "delay": 7,
      "result": "Sin consolidación, edema ni neumotórax; sin hallazgos agudos específicos en la radiografía basal. Una radiografía normal no excluye TEP.",
      "repeatable": true,
      "dynamic": "chest-baseline",
      "chestAcquisition": {
        "kind": "baseline",
        "episodes": []
      },
      "v2ProtocolContext": true
    },
    {
      "id": "g_v2_routine_resp_05_neutrophils",
      "label": "Recuento de neutrófilos",
      "aliases": [
        "Recuento de neutrófilos",
        "neutrófilos",
        "recuento de neutrófilos"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "neutrophils",
      "v2ProtocolContext": true,
      "result": "Neutrófilos 71% (7.242/µL).",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_05_magnesium",
      "label": "Magnesio sérico",
      "aliases": [
        "Magnesio sérico",
        "magnesio sérico",
        "magnesemia"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "magnesium",
      "v2ProtocolContext": true,
      "result": "Magnesio 2 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_05_wbc",
      "label": "Recuento de leucocitos",
      "aliases": [
        "Recuento de leucocitos",
        "leucocitos",
        "recuento de leucocitos",
        "recuento leucocitario"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "wbc",
      "v2ProtocolContext": true,
      "result": "Leucocitos 10.200/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_05_urea",
      "label": "Urea sanguínea",
      "aliases": [
        "Urea sanguínea",
        "urea",
        "uremia"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "urea",
      "v2ProtocolContext": true,
      "result": "Urea 31 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_05_sodium",
      "label": "Sodio sérico",
      "aliases": [
        "Sodio sérico",
        "sodio",
        "natremia"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "sodium",
      "v2ProtocolContext": true,
      "result": "Sodio 139 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_05_potassium",
      "label": "Potasio sérico",
      "aliases": [
        "Potasio sérico",
        "potasio",
        "kalemia",
        "potasemia"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "potassium",
      "v2ProtocolContext": true,
      "result": "Potasio 4,1 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_05_electrolytes",
      "label": "Ionograma",
      "aliases": [
        "Ionograma",
        "ionograma",
        "electrolitos",
        "electrolitos séricos"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "electrolytes",
      "v2ProtocolContext": true,
      "result": "Sodio 139 mmol/L; potasio 4,1 mmol/L; magnesio 2 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_05_abg",
      "label": "Gasometría arterial",
      "aliases": [
        "Gasometría arterial",
        "gasometría",
        "gasometría arterial",
        "gases arteriales"
      ],
      "type": "lab",
      "delay": 10,
      "protocolKey": "abg",
      "v2ProtocolContext": true,
      "result": "Aire ambiente: pH 7,45, PaCO2 32 mmHg, PaO2 65 mmHg, HCO3 21 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_05_lactate",
      "label": "Lactato",
      "aliases": [
        "Lactato",
        "lactato",
        "lactato arterial",
        "ácido láctico"
      ],
      "type": "lab",
      "delay": 12,
      "protocolKey": "lactate",
      "v2ProtocolContext": true,
      "result": "Lactato 1,4 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_05_gas_lactate",
      "label": "Gasometría arterial + lactato",
      "aliases": [
        "gasometría arterial + lactato",
        "gasometría y lactato",
        "gases arteriales y lactato"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Aire ambiente: pH 7,45, PaCO2 32 mmHg, PaO2 65 mmHg, HCO3 21 mmol/L. Lactato 1,4 mmol/L.",
      "v2ProtocolContext": true,
      "repeatable": true,
      "routinePanelKey": "gas_lactate"
    },
    {
      "id": "ldh",
      "label": "LDH sérica",
      "aliases": [
        "ldh",
        "lactato deshidrogenasa",
        "ldh sérica"
      ],
      "type": "lab",
      "gameHours": 0.5833333333333334,
      "delay": 35,
      "result": "LDH 240 U/L. Valor basal simulado; interpretar según el contexto clínico.",
      "v2ProtocolContext": true
    }
  ],
  "studyPanelCoverage": {
    "g_resp05_labs": [
      "g_r9_resp_05_hemograma",
      "coagulograma",
      "g_r9_resp_05_renal"
    ],
    "g_v2_routine_resp_05_gas_lactate": [
      "g_v2_routine_resp_05_abg",
      "g_v2_routine_resp_05_lactate"
    ],
    "g_resp05_troponin": [
      "g_r9_resp_05_troponina",
      "g_r9_resp_05_bnp"
    ]
  },
  "studyOrderGroups": {
    "g_resp05_labs": [
      "g_r9_resp_05_hemograma",
      "coagulograma",
      "g_r9_resp_05_renal"
    ],
    "g_v2_routine_resp_05_gas_lactate": [
      "g_v2_routine_resp_05_abg",
      "g_v2_routine_resp_05_lactate"
    ],
    "g_resp05_troponin": [
      "g_r9_resp_05_troponina",
      "g_r9_resp_05_bnp"
    ]
  },
  "studyGasPanel": {
    "id": "g_v2_routine_resp_05_gas_lactate",
    "abg": "g_v2_routine_resp_05_abg",
    "lactate": "g_v2_routine_resp_05_lactate"
  },
  "eq": {
    "v2_protocol_ecg": "g_resp05_ecg",
    "v2_protocol_leg_doppler": "g_resp05_doppler",
    "v2_protocol_inr": "inr",
    "v2_protocol_coag": "coagulograma",
    "v2_protocol_ddimer": "g_resp05_ddimer",
    "v2_protocol_creatinine": "creatinina",
    "v2_protocol_cbc": "g_r9_resp_05_hemograma",
    "v2_protocol_hb": "g_r9_resp_05_hemoglobina",
    "v2_protocol_platelets": "g_r9_resp_05_plaquetas",
    "v2_protocol_aptt": "g_r9_resp_05_ttp_a",
    "v2_protocol_renal": "g_r9_resp_05_renal",
    "v2_protocol_bnp": "g_r9_resp_05_bnp",
    "rx_torax": "g_v2_cxr_resp_05",
    "peri_rx": "g_v2_cxr_resp_05",
    "v2_protocol_cxr": "g_v2_cxr_resp_05",
    "v2_protocol_neutrophils": "g_v2_routine_resp_05_neutrophils",
    "v2_protocol_magnesium": "g_v2_routine_resp_05_magnesium",
    "v2_protocol_wbc": "g_v2_routine_resp_05_wbc",
    "v2_protocol_urea": "g_v2_routine_resp_05_urea",
    "v2_protocol_sodium": "g_v2_routine_resp_05_sodium",
    "v2_protocol_potassium": "g_v2_routine_resp_05_potassium",
    "v2_protocol_electrolytes": "g_v2_routine_resp_05_electrolytes",
    "v2_protocol_abg": "g_v2_routine_resp_05_abg",
    "v2_protocol_lactate": "g_v2_routine_resp_05_lactate",
    "gasometria": "g_v2_routine_resp_05_gas_lactate"
  }
};
