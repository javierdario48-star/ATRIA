// Extracted study definitions from R10U (SHA-256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
export default {
  "id": "RESP-03",
  "studies": [
    {
      "aliases": [
        "gasometria",
        "gases arteriales",
        "gasometría arterial"
      ],
      "delay": 5,
      "dynamic": true,
      "id": "g_resp03_gas",
      "label": "Gasometría arterial",
      "repeatable": true,
      "result": "Aire ambiente: pH7,29, PaCO2 64mmHg, PaO2 48mmHg, HCO3 30mmol/l. Acidosis respiratoria aguda sobre retención crónica de CO2.",
      "type": "lab",
      "protocolKey": "abg",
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
        "radiografia torax",
        "rx torax"
      ],
      "delay": 7,
      "id": "g_resp03_cxr",
      "label": "Radiografía de tórax",
      "result": "Hiperinsuflación pulmonar sin consolidación, edema ni neumotórax.",
      "type": "imaging",
      "protocolKey": "cxr",
      "v2ProtocolContext": true,
      "repeatable": true,
      "dynamic": "chest-baseline",
      "chestAcquisition": {
        "kind": "baseline",
        "episodes": []
      }
    },
    {
      "aliases": [
        "ecg",
        "electrocardiograma"
      ],
      "delay": 5,
      "id": "g_resp03_ecg",
      "label": "Electrocardiograma",
      "result": "Taquicardia sinusal112/min, sin isquemia aguda ni arritmia sostenida.",
      "type": "procedure",
      "protocolKey": "ecg",
      "v2ProtocolContext": true
    },
    {
      "aliases": [
        "hemograma",
        "creatinina",
        "ionograma"
      ],
      "delay": 8,
      "id": "g_resp03_labs",
      "label": "Hemograma, creatinina e ionograma",
      "result": "Leucocitos13.600/µl, creatinina0,9mg/dl, potasio3,8mmol/l; hemoglobina14,8g/dl.",
      "type": "lab",
      "v2ProtocolContext": true,
      "routinePanelKey": "g_resp03_labs"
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
      "result": "Creatinina 0,9 mg/dL.",
      "exactComponent": true,
      "protocolKey": "creatinine",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "potasio",
      "label": "Potasio sérico",
      "aliases": [
        "potasio",
        "kalemia",
        "potasemia"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Potasio 3,8 mmol/L.",
      "exactComponent": true,
      "protocolKey": "potassium",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_03_hemograma",
      "componentId": "hemograma",
      "parentStudyId": "g_resp03_labs",
      "label": "Hemograma",
      "aliases": [
        "hemograma",
        "hemograma completo",
        "biometría hemática",
        "cbc"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Hemoglobina 14,8 g/dL; hematocrito 44%; VCM 91 fL; leucocitos 13.600/µL; neutrófilos 81% (11.016/µL); plaquetas 260.000/µL.",
      "exactComponent": true,
      "protocolKey": "cbc",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_03_hemoglobina",
      "componentId": "hemoglobina",
      "parentStudyId": "g_resp03_labs",
      "label": "Hemoglobina",
      "aliases": [
        "hemoglobina",
        "hb"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Hemoglobina 14,8 g/dL.",
      "exactComponent": true,
      "protocolKey": "hb",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_03_leucocitos",
      "componentId": "leucocitos",
      "parentStudyId": "g_resp03_labs",
      "label": "Recuento de leucocitos",
      "aliases": [
        "leucocitos",
        "recuento leucocitario",
        "recuento de leucocitos"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Leucocitos 13.600/µL.",
      "exactComponent": true,
      "protocolKey": "wbc",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_03_renal",
      "componentId": "renal",
      "parentStudyId": "g_resp03_labs",
      "label": "Función renal",
      "aliases": [
        "función renal",
        "perfil renal"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Urea 39 mg/dL; creatinina 0,9 mg/dL.",
      "exactComponent": true,
      "protocolKey": "renal",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_r9_resp_03_ionograma",
      "componentId": "ionograma",
      "parentStudyId": "g_resp03_labs",
      "label": "Ionograma",
      "aliases": [
        "ionograma",
        "electrolitos",
        "electrolitos séricos"
      ],
      "type": "lab",
      "delay": 8,
      "result": "Sodio 139 mmol/L; potasio 3,8 mmol/L; magnesio 1,9 mg/dL.",
      "exactComponent": true,
      "protocolKey": "electrolytes",
      "v2ProtocolContext": true,
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_03_neutrophils",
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
      "result": "Neutrófilos 81% (11.016/µL).",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_03_magnesium",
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
      "result": "Magnesio 1,9 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_03_inr",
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
      "id": "g_v2_routine_resp_03_aptt",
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
      "id": "g_v2_routine_resp_03_coag",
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
      "id": "g_v2_routine_resp_03_platelets",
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
      "result": "Plaquetas 260.000/µL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_03_urea",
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
      "result": "Urea 39 mg/dL.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_03_sodium",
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
      "id": "g_v2_routine_resp_03_lactate",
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
      "result": "Lactato 1,5 mmol/L.",
      "repeatable": true
    },
    {
      "id": "g_v2_routine_resp_03_gas_lactate",
      "label": "Gasometría arterial + lactato",
      "aliases": [
        "gasometría arterial + lactato",
        "gasometría y lactato",
        "gases arteriales y lactato"
      ],
      "type": "lab",
      "delay": 12,
      "result": "Aire ambiente: pH7,29, PaCO2 64mmHg, PaO2 48mmHg, HCO3 30mmol/l. Acidosis respiratoria aguda sobre retención crónica de CO2. Lactato 1,5 mmol/L.",
      "v2ProtocolContext": true,
      "repeatable": true,
      "dynamic": true,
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
      "result": "LDH 205 U/L. Valor basal simulado; interpretar según el contexto clínico.",
      "v2ProtocolContext": true
    }
  ],
  "studyPanelCoverage": {
    "g_resp03_labs": [
      "g_r9_resp_03_hemograma",
      "g_r9_resp_03_renal",
      "g_r9_resp_03_ionograma"
    ],
    "g_v2_routine_resp_03_gas_lactate": [
      "g_resp03_gas",
      "g_v2_routine_resp_03_lactate"
    ]
  },
  "studyOrderGroups": {
    "g_resp03_labs": [
      "g_r9_resp_03_hemograma",
      "g_r9_resp_03_renal",
      "g_r9_resp_03_ionograma"
    ],
    "g_v2_routine_resp_03_gas_lactate": [
      "g_resp03_gas",
      "g_v2_routine_resp_03_lactate"
    ]
  },
  "studyGasPanel": {
    "id": "g_v2_routine_resp_03_gas_lactate",
    "abg": "g_resp03_gas",
    "lactate": "g_v2_routine_resp_03_lactate"
  },
  "eq": {
    "rx_torax": "g_resp03_cxr",
    "peri_rx": "g_resp03_cxr",
    "gasometria": "g_resp03_gas",
    "v2_protocol_abg": "g_resp03_gas",
    "v2_protocol_cxr": "g_resp03_cxr",
    "v2_protocol_ecg": "g_resp03_ecg",
    "v2_protocol_creatinine": "creatinina",
    "v2_protocol_potassium": "potasio",
    "v2_protocol_cbc": "g_r9_resp_03_hemograma",
    "v2_protocol_hb": "g_r9_resp_03_hemoglobina",
    "v2_protocol_wbc": "g_r9_resp_03_leucocitos",
    "v2_protocol_renal": "g_r9_resp_03_renal",
    "v2_protocol_electrolytes": "g_r9_resp_03_ionograma",
    "v2_protocol_neutrophils": "g_v2_routine_resp_03_neutrophils",
    "v2_protocol_magnesium": "g_v2_routine_resp_03_magnesium",
    "v2_protocol_inr": "g_v2_routine_resp_03_inr",
    "v2_protocol_aptt": "g_v2_routine_resp_03_aptt",
    "v2_protocol_coag": "g_v2_routine_resp_03_coag",
    "v2_protocol_platelets": "g_v2_routine_resp_03_platelets",
    "v2_protocol_urea": "g_v2_routine_resp_03_urea",
    "v2_protocol_sodium": "g_v2_routine_resp_03_sodium",
    "v2_protocol_lactate": "g_v2_routine_resp_03_lactate"
  }
};
