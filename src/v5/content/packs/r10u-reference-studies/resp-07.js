// Extracted study definitions from R10U (SHA-256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
export default {
  "id": "RESP-07",
  "studies": [
    {
      "aliases": [
        "ecografia pulmonar",
        "pocus pulmonar",
        "ecografía de torax"
      ],
      "delay": 5,
      "id": "g_resp07_pocus",
      "label": "Ecografía pulmonar inmediata si no demora",
      "result": "Ausencia de deslizamiento pleural y de líneasB en hemitórax derecho. El diagnóstico de tensión es clínico; no esperar este resultado para descomprimir.",
      "type": "imaging",
      "protocolKey": "lung_us",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "radiografía de tórax",
        "radiografía torácica",
        "radiografía tórax",
        "rx tórax",
        "rx de tórax",
        "placa de tórax",
        "radiografia de torax",
        "rx torax"
      ],
      "delay": 7,
      "dynamic": "chest-phase",
      "id": "g_resp07_cxr",
      "label": "Radiografía de tórax",
      "repeatable": true,
      "result": "Radiografía basal: neumotórax derecho extenso con desplazamiento mediastínico, compatible con neumotórax a tensión. No retrasar la descompresión por la radiografía.",
      "type": "imaging",
      "protocolKey": "cxr",
      "v2ProtocolContext": true,
      "chestAcquisition": {
        "kind": "pleural",
        "procedure": "chest_drainage",
        "bridge": "needle_decompression",
        "settleMinutes": 2,
        "recurrence": "resp07_recurrent_tension",
        "baseline": "Radiografía basal: neumotórax derecho extenso con desplazamiento mediastínico, compatible con neumotórax a tensión. No retrasar la descompresión por la radiografía.",
        "bridgeReport": "Control tras descompresión de urgencia: neumotórax derecho residual; todavía no se ha confirmado drenaje pleural definitivo. La expansión exacta no está cuantificada.",
        "earlyDrain": "Control tras colocación de drenaje pleural derecho: drenaje registrado, expansión pulmonar aún en evaluación. No se cuantifica neumotórax residual ni posición exacta del tubo.",
        "resolvedTension": "Control tras drenaje pleural derecho: reexpansión pulmonar parcial en el escenario simulado, sin signos radiológicos de tensión persistente. Puede persistir neumotórax residual. La posición exacta de la punta del tubo no está modelada.",
        "persistent": "Control tras intervención pleural: persisten hallazgos compatibles con compromiso pleural. Reevaluar funcionamiento del drenaje y estado hemodinámico; no se certifica reexpansión completa."
      }
    },
    {
      "aliases": [
        "gasometria",
        "lactato",
        "gases arteriales"
      ],
      "delay": 5,
      "dynamic": true,
      "id": "g_resp07_gas",
      "label": "Gasometría y lactato",
      "repeatable": true,
      "result": "Hipoxemia grave y lactato4,6mmol/l en la evaluación inicial; no demorar descompresión por toma de muestra.",
      "type": "lab",
      "v2ProtocolContext": true,
      "routinePanelKey": "gas_lactate"
    },
    {
      "id": "g_v2_part_g_resp07_gas_abg",
      "protocolKey": "abg",
      "parentProtocolId": "g_resp07_gas",
      "label": "Gasometría arterial",
      "aliases": [
        "Gasometría arterial",
        "gasometría",
        "gasometría arterial",
        "gases arteriales"
      ],
      "type": "lab",
      "delay": 5,
      "result": "Aire ambiente: pH 7,28, PaCO2 43 mmHg, PaO2 42 mmHg, HCO3 20 mmol/L.",
      "exactComponent": true,
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_v2_part_g_resp07_gas_lactate",
      "protocolKey": "lactate",
      "parentProtocolId": "g_resp07_gas",
      "label": "Lactato",
      "aliases": [
        "Lactato",
        "lactato",
        "lactato arterial",
        "ácido láctico"
      ],
      "type": "lab",
      "delay": 5,
      "result": "Lactato basal 4,6 mmol/L. No se dispone de cinética de control.",
      "exactComponent": true,
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_neutrophils",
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
      "result": "Neutrófilos 76% (8.512/µL).",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_magnesium",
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
      "id": "g_v2_routine_resp_07_inr",
      "label": "INR",
      "aliases": [
        "INR",
        "inr",
        "razón internacional normalizada"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "inr",
      "v2ProtocolContext": true,
      "result": "INR 1.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_aptt",
      "label": "TTPa",
      "aliases": [
        "TTPa",
        "ttpa",
        "aptt",
        "tiempo de tromboplastina parcial activada"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "aptt",
      "v2ProtocolContext": true,
      "result": "TTPa 30 s.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_coag",
      "label": "Coagulograma",
      "aliases": [
        "Coagulograma",
        "coagulograma",
        "coagulograma urgente",
        "coagulograma urgente e inr",
        "coagulación",
        "perfil de coagulación"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "coag",
      "v2ProtocolContext": true,
      "result": "INR 1; TTPa 30 s.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_hb",
      "label": "Hemoglobina",
      "aliases": [
        "Hemoglobina",
        "hemoglobina",
        "hb"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "hb",
      "v2ProtocolContext": true,
      "result": "Hemoglobina 14,6 g/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_wbc",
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
      "result": "Leucocitos 11.200/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_platelets",
      "label": "Recuento de plaquetas",
      "aliases": [
        "Recuento de plaquetas",
        "plaquetas",
        "recuento de plaquetas",
        "recuento plaquetario"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "platelets",
      "v2ProtocolContext": true,
      "result": "Plaquetas 248.000/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_cbc",
      "label": "Hemograma",
      "aliases": [
        "Hemograma",
        "hemograma",
        "hemograma completo",
        "biometría hemática",
        "cbc"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "cbc",
      "v2ProtocolContext": true,
      "result": "Hemoglobina 14,6 g/dL; hematocrito 44%; VCM 90 fL; leucocitos 11.200/µL; neutrófilos 76% (8.512/µL); plaquetas 248.000/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_creatinine",
      "label": "Creatinina sérica",
      "aliases": [
        "Creatinina sérica",
        "creatinina",
        "creatininemia"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "creatinine",
      "v2ProtocolContext": true,
      "result": "Creatinina 1 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_urea",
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
      "result": "Urea 34 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_renal",
      "label": "Función renal",
      "aliases": [
        "Función renal",
        "función renal",
        "perfil renal"
      ],
      "type": "lab",
      "delay": 35,
      "protocolKey": "renal",
      "v2ProtocolContext": true,
      "result": "Urea 34 mg/dL; creatinina 1 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_sodium",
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
      "id": "g_v2_routine_resp_07_potassium",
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
      "result": "Potasio 4,2 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_07_electrolytes",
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
      "result": "Sodio 139 mmol/L; potasio 4,2 mmol/L; magnesio 2 mg/dL.",
      "repeatable": true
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
      "result": "LDH 230 U/L. Valor basal simulado; interpretar según el contexto clínico.",
      "v2ProtocolContext": true
    }
  ],
  "studyPanelCoverage": {
    "g_resp07_gas": [
      "g_v2_part_g_resp07_gas_abg",
      "g_v2_part_g_resp07_gas_lactate"
    ]
  },
  "studyOrderGroups": {
    "g_resp07_gas": [
      "g_v2_part_g_resp07_gas_abg",
      "g_v2_part_g_resp07_gas_lactate"
    ]
  },
  "studyGasPanel": {
    "id": "g_resp07_gas",
    "abg": "g_v2_part_g_resp07_gas_abg",
    "lactate": "g_v2_part_g_resp07_gas_lactate"
  },
  "eq": {
    "rx_torax": "g_resp07_cxr",
    "peri_rx": "g_resp07_cxr",
    "gasometria": "g_resp07_gas",
    "v2_protocol_lung_us": "g_resp07_pocus",
    "v2_protocol_cxr": "g_resp07_cxr",
    "v2_protocol_abg": "g_v2_part_g_resp07_gas_abg",
    "v2_protocol_lactate": "g_v2_part_g_resp07_gas_lactate",
    "v2_protocol_neutrophils": "g_v2_routine_resp_07_neutrophils",
    "v2_protocol_magnesium": "g_v2_routine_resp_07_magnesium",
    "v2_protocol_inr": "g_v2_routine_resp_07_inr",
    "v2_protocol_aptt": "g_v2_routine_resp_07_aptt",
    "v2_protocol_coag": "g_v2_routine_resp_07_coag",
    "v2_protocol_hb": "g_v2_routine_resp_07_hb",
    "v2_protocol_wbc": "g_v2_routine_resp_07_wbc",
    "v2_protocol_platelets": "g_v2_routine_resp_07_platelets",
    "v2_protocol_cbc": "g_v2_routine_resp_07_cbc",
    "v2_protocol_creatinine": "g_v2_routine_resp_07_creatinine",
    "v2_protocol_urea": "g_v2_routine_resp_07_urea",
    "v2_protocol_renal": "g_v2_routine_resp_07_renal",
    "v2_protocol_sodium": "g_v2_routine_resp_07_sodium",
    "v2_protocol_potassium": "g_v2_routine_resp_07_potassium",
    "v2_protocol_electrolytes": "g_v2_routine_resp_07_electrolytes"
  }
};
