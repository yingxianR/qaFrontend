import storage from 'store'
import { ACCESS_TOKEN } from '@/store/mutation-types'

const base = process.env.VUE_APP_DATA_FACTORY_API || window.location.protocol + '//' + window.location.hostname + ':8080/qaPlatform/data-factory'

const accountCidTokens = {
  test: process.env.VUE_APP_ACCOUNT_CID_TOKEN_TEST,
  oxi: process.env.VUE_APP_ACCOUNT_CID_TOKEN_OXI,
  sun: process.env.VUE_APP_ACCOUNT_CID_TOKEN_SUN
}

function accountHeaders (env) {
  const token = accountCidTokens[env]
  if (!token) throw new Error(env + ' 环境未配置批量建账号的 CID token')
  return { 'X-CID-Token': token }
}

async function request (path, options = {}, binary = false) {
  let response
  try {
    response = await fetch(base + path, {
      cache: 'no-store',
      ...options,
      headers: { ...options.headers, [ACCESS_TOKEN]: storage.get(ACCESS_TOKEN) || '' }
    })
  } catch (_) {
    throw new Error(path === '/create' ? '创建结果待核实，请先核对组织人员列表' : '无法连接质量平台后端，请检查连接后再试')
  }
  if (!response.ok) {
    if (path === '/create' && response.status >= 500) throw new Error('创建结果待核实，请先核对组织人员列表')
    const error = await response.json().catch(() => ({}))
    const reason = response.status === 401 ? '请重新登录质量平台' : ''
    throw Object.assign(new Error(error.message || reason || '请求失败（' + response.status + '）'), { status: response.status })
  }
  return binary ? response.blob() : response.json()
}

function post (data) {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
}

export function listEnvironments () {
  return request('/environments')
}

export function cleanupMiniProgramAccount (env, mobile) {
  return request('/mini-program-accounts/cleanup', post({ env, mobile }))
}

export function previewMiniProgramAccount (env, mobile) {
  return request('/mini-program-accounts/preview', post({ env, mobile }))
}

export function latestProjectRun () {
  return request('/project/status', post({}))
}

export function acknowledgeProjectRun (runId) {
  return request('/project/acknowledge', post({ runId }))
}

export function projectRequest (action, token, input, cidToken = '') {
  const options = post(input)
  options.headers['X-DHB-Token'] = token
  if (cidToken) options.headers['X-CID-Token'] = cidToken
  return request('/project/' + action, options)
}

export function accountRequest (action, env, tenant, person) {
  const options = post({ env, tenant, person })
  Object.assign(options.headers, accountHeaders(env))
  return request('/' + action, options)
}

export function readWorkbook (file) {
  const data = new FormData()
  data.append('file', file)
  return request('/excel/read', { method: 'POST', body: data })
}

export async function downloadWorkbook (rows, env) {
  const blob = await request(rows ? '/excel/result' : '/excel/template?env=' + encodeURIComponent(env), rows ? post(rows) : { headers: accountHeaders(env) }, true)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = rows ? '账号创建结果.xlsx' : '批量建账号模板.xlsx'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function matchingRoles (options, categories) {
  const backOffice = categories.includes('2')
  const project = categories.includes('4')
  if (categories.includes('1') || (backOffice && project)) return options.roles
  return options.roles.filter(role => (backOffice && role.funType === 1) || (project && role.funType === 2))
}

function resolve (choices, label, field) {
  const items = choices.filter(option => option.label === label || option.value === label)
  if (items.length !== 1) throw new Error(field + '无效或重名，请核对当前组织的选项：' + label)
  return items[0].value
}

export function personFromRow (row, options) {
  const [realName, mobile, category, roles, designer = '否', level] = row
  if (!realName || !/^1\d{10}$/.test(mobile)) throw new Error('请填写姓名和 11 位手机号')
  if (!roles) throw new Error('请填写岗位名称')
  if (designer && !['是', '否'].includes(designer)) throw new Error('是否设计师只能选择是或否')
  const categories = (category || '超级管理').split(/[,，、]/).map(label => resolve(options.categories, label.trim(), '岗位类别'))
  const isDesigner = designer === '是'
  if (isDesigner && !categories.includes('4')) throw new Error('设计师的岗位类别须包含项目管理')
  if (isDesigner && !level) throw new Error('请选择设计师级别')
  const available = matchingRoles(options, categories)
  return {
    realName,
    mobile,
    userName: realName + '1',
    password: '123456Ab',
    gender: 1,
    baseRole: categories.join(','),
    roleIds: roles.split(/[,，、]/).map(label => resolve(available, label.trim(), '岗位名称')),
    isDesigner: isDesigner ? 1 : 2,
    designerLevel: isDesigner ? resolve(options.levels, level, '设计师级别') : undefined
  }
}
