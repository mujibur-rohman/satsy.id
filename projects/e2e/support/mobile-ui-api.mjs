// Synthetic in-memory API for isolated UI tests. Never connects to user data.
import { createServer } from "node:http"
import { randomUUID } from "node:crypto"
const now = new Date().toISOString()
const future = (hours) => new Date(Date.now() + hours * 3600000).toISOString()
const user = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "rina@example.test",
  displayName: "Rina Putri",
  timezone: "Asia/Jakarta",
  locale: "id-ID",
  plan: "pro",
  planExpiresAt: future(720),
  storagePurgeAt: null,
  primaryChannel: "telegram",
  onboardedAt: now
}
const base = {
  status: "active",
  sortOrder: 0,
  body: null,
  dueAt: null,
  endsAt: null,
  allDay: false,
  recurrence: null,
  recurrenceUntil: null,
  leadMinutes: null,
  priority: 3,
  tags: [],
  snoozedUntil: null,
  completedAt: null,
  sourceMessageId: null,
  createdBy: "user",
  createdAt: now,
  updatedAt: now
}
let items = [
  {
    ...base,
    id: randomUUID(),
    kind: "reminder",
    title: "Bayar tagihan internet",
    dueAt: future(1),
    priority: 1,
    tags: ["Pribadi"]
  },
  {
    ...base,
    id: randomUUID(),
    kind: "task",
    title: "Kirim revisi proposal ke klien",
    body: "Periksa kembali rincian biaya dan jadwal pengerjaan.",
    dueAt: future(2),
    priority: 2,
    tags: ["Kerja"]
  },
  {
    ...base,
    id: randomUUID(),
    kind: "task",
    status: "in_progress",
    title: "Siapkan materi presentasi",
    dueAt: future(24),
    tags: ["Kerja"]
  },
  {
    ...base,
    id: randomUUID(),
    kind: "task",
    status: "done",
    title: "Kirim invoice Oktober",
    completedAt: now,
    tags: ["Kerja"]
  },
  {
    ...base,
    id: randomUUID(),
    kind: "event",
    title: "Diskusi proyek dengan tim",
    dueAt: future(3),
    endsAt: future(4),
    tags: ["Kerja"]
  },
  {
    ...base,
    id: randomUUID(),
    kind: "reminder",
    title: "Pesan tiket perjalanan akhir pekan",
    dueAt: future(26),
    tags: ["Pribadi"]
  }
]
let notes = [
  {
    id: randomUUID(),
    kind: "note",
    title: "Ide konten minggu depan",
    content:
      "Tips mengatur waktu untuk freelancer. Bikin contoh rutinitas yang sederhana dan bisa dicoba hari ini.",
    importance: 0.5,
    tags: ["Ide"],
    createdAt: now,
    updatedAt: now
  },
  {
    id: randomUUID(),
    kind: "note",
    title: "Catatan meeting klien",
    content:
      "Kirim revisi proposal sebelum Jumat. Fokus pada alur onboarding yang lebih singkat.",
    importance: 0.5,
    tags: ["Kerja"],
    createdAt: now,
    updatedAt: now
  }
]
const transactions = [
  {
    id: randomUUID(),
    type: "expense",
    amountIdr: 25000,
    occurredAt: now,
    occurredTimezone: user.timezone,
    merchant: "Kedai Kopi",
    description: "Kopi sebelum kerja",
    category: "Makanan & minuman",
    paymentSource: "GoPay",
    attachment: null,
    createdAt: now
  },
  {
    id: randomUUID(),
    type: "income",
    amountIdr: 4500000,
    occurredAt: now,
    occurredTimezone: user.timezone,
    merchant: "Proyek desain",
    description: "Pelunasan proyek",
    category: "Freelance",
    paymentSource: "BCA",
    attachment: null,
    createdAt: now
  }
]
const energy = {
  tier: "pro",
  period: now.slice(0, 7) + "-01",
  refillsOn: future(720).slice(0, 10),
  limit: 300,
  purchased: 0,
  spent: 42,
  remaining: 258
}
const page = (key, data, url) => ({
  [key]: data,
  total: data.length,
  limit: Number(url.searchParams.get("limit") || 200),
  offset: 0
})
const srv = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:3190")
  const path = url.pathname.replace("/api/v1", "")
  res.setHeader(
    "Access-Control-Allow-Origin",
    req.headers.origin || "http://localhost:3002"
  )
  res.setHeader("Access-Control-Allow-Credentials", "true")
  res.setHeader("Access-Control-Allow-Headers", "content-type")
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS")
  if (req.method === "OPTIONS") {
    res.writeHead(204)
    return res.end()
  }
  let body = {}
  for await (const chunk of req) body._raw = (body._raw || "") + chunk
  if (body._raw) {
    try {
      body = JSON.parse(body._raw)
    } catch {
      body = {}
    }
  }
  const locale = req.headers.cookie?.includes("satsy_locale=en-US") ? "en-US" : user.locale
  const free = req.headers.cookie?.includes("ui_test_free=1")
  const requestUser = { ...user, locale, ...(free ? { plan: "free", planExpiresAt: null } : {}) }
  const requestEnergy = free ? { ...energy, tier: "free", limit: 0, purchased: 0, spent: 0, remaining: 0 } : energy
  let data
  if (path === "/auth/me") data = requestUser
  else if (path === "/users/preferences")
    data = {
      persona: "ramah",
      timezone: user.timezone,
      locale,
      primaryChannel: user.primaryChannel
    }
  else if (path === "/users/account")
    data = { email: user.email, displayName: user.displayName }
  else if (path === "/energy") data = requestEnergy
  else if (path === "/billing")
    data = {
      configured: true,
      prices: {
        small_monthly: 19000,
        small_yearly: 190000,
        pro_monthly: 49000,
        pro_yearly: 490000,
        max_monthly: 149000,
        max_yearly: 1490000
      },
      subscription: free ? null : {
        plan: "pro_monthly",
        status: "active",
        currentPeriodEnd: future(720),
        cancelAtPeriodEnd: false
      },
      upgrade: null,
      storagePurgeAt: null,
      energy: requestEnergy,
      storage: { usedBytes: 12000000, limitBytes: 15000000000 }
    }
  else if (path === "/channels")
    data = [
      {
        id: "demo-telegram",
        channel: "telegram",
        displayIdentity: "@rina_demo",
        linkedAt: now
      }
    ]
  else if (path === "/calendar/connection")
    data = {
      available: true,
      entitled: true,
      connected: false,
      writeEnabled: false,
      accountEmail: null,
      status: "disconnected",
      lastSyncedAt: null
    }
  else if (path === "/items/navigation-counts")
    data = { today: 3, reminders: 2, tasks: 2 }
  else if (path === "/items/tags")
    data = {
      tags: [
        { tag: "Kerja", count: 3 },
        { tag: "Pribadi", count: 2 }
      ]
    }
  else if (path === "/items" && req.method === "POST") {
    data = { ...base, ...body, id: randomUUID(), conflicts: [] }
    items.push(data)
  } else if (path === "/items") {
    let list = items
    for (const key of ["kind", "status"])
      if (url.searchParams.get(key))
        list = list.filter((i) =>
          url.searchParams.get(key).split(",").includes(i[key])
        )
    if (url.searchParams.get("q"))
      list = list.filter((i) =>
        i.title.toLowerCase().includes(url.searchParams.get("q").toLowerCase())
      )
    data = page("items", list, url)
  } else if (path === "/items/tasks/board" && req.method === "PATCH") {
    const moves = body.tasks || []
    items = items.map((item) => {
      const move = moves.find((m) => m.id === item.id)
      return move
        ? { ...item, ...move, completedAt: move.status === "done" ? now : null }
        : item
    })
    data = { affected: moves.length }
  } else if (path.startsWith("/items/") && path.endsWith("/complete")) {
    const id = path.split("/")[2]
    items = items.map((item) =>
      item.id === id ? { ...item, status: "done", completedAt: now } : item
    )
    data = items.find((item) => item.id === id)
  } else if (path.startsWith("/items/") && req.method === "PATCH") {
    const id = path.split("/")[2]
    items = items.map((i) => (i.id === id ? { ...i, ...body } : i))
    data = { ...items.find((i) => i.id === id), conflicts: [] }
  } else if (path === "/memories" && req.method === "POST") {
    data = {
      ...body,
      id: randomUUID(),
      kind: "note",
      importance: 0.5,
      tags: body.tags || [],
      createdAt: now,
      updatedAt: now
    }
    notes.push(data)
  } else if (path === "/memories") data = page("notes", notes, url)
  else if (path === "/memories/search") data = { hits: [] }
  else if (path === "/folders") data = { folders: [] }
  else if (path === "/attachments" || path === "/attachments/trash")
    data = page("attachments", [], url)
  else if (path === "/finance/categories")
    data = ["Makanan & minuman", "Transportasi", "Freelance"]
  else if (path === "/finance/summary")
    data = {
      from: now,
      to: future(720),
      income: 4500000,
      expense: 25000,
      transactionCount: 2,
      categories: [{ category: "Makanan & minuman", amount: 25000 }],
      sources: [
        { source: "BCA", income: 4500000, expense: 0, count: 1 },
        { source: "GoPay", income: 0, expense: 25000, count: 1 }
      ],
      budgets: [],
      timeline: [{ bucket: now.slice(0, 10), income: 4500000, expense: 25000 }],
      comparison: { from: now, to: now, income: 0, expense: 0 }
    }
  else if (path === "/finance/transactions")
    data = { ...page("items", transactions, url), nextOffset: null }
  else if (path === "/finance/budgets") data = []
  else if (path === "/billing/channels") data = [
    { code: "QRIS2", name: "QRIS", group: "qris", iconUrl: null, minAmount: 1000, maxAmount: 5000000 },
    { code: "BRIVA", name: "BRI Virtual Account", group: "virtual_account", iconUrl: null, minAmount: 1000, maxAmount: null },
    { code: "BNIVA", name: "BNI Virtual Account", group: "virtual_account", iconUrl: null, minAmount: 1000, maxAmount: null },
    { code: "OVO", name: "OVO", group: "ewallet", iconUrl: null, minAmount: 1000, maxAmount: null },
    { code: "ALFAMART", name: "Alfamart", group: "retail", iconUrl: null, minAmount: 1000, maxAmount: null },
  ]
  else if (/^\/billing\/payments\/[0-9a-f-]{36}(?:\/check)?$/.test(path)) data = {
    id: path.split("/")[3], plan: "pro_monthly", kind: "purchase", energyUnits: null,
    amountIdr: 35000, status: "pending", method: "briva", paymentName: "BRI Virtual Account",
    qrUrl: null, payCode: "0008888123456", checkoutUrl: null, instructions: [],
    invoice: "SATSY-UI-TEST", reference: "UI-TEST", expiresAt: future(24), paidAt: null, createdAt: now
  }
  else if (path === "/billing/payments") data = []
  else if (path === "/health/live") data = { ok: true }
  else {
    console.log(req.method, path)
    data = []
  }
  res.setHeader("Content-Type", "application/json")
  res.end(JSON.stringify(data))
})
const port = Number(process.env.MOBILE_UI_API_PORT || 3190)
srv.listen(port, "127.0.0.1", () =>
  console.log(`Synthetic mobile UX API ready on ${port}`)
)
