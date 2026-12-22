<template>
  <main class="factory">
    <a-card title="环境与组织" :bordered="false">
      <a-form class="factory-fields" layout="vertical">
        <a-form-item label="环境">
          <a-select :value="environment" :disabled="busy || !environments.length" @change="changeEnvironment">
            <a-select-option v-for="env in environments" :key="env" :value="env">{{ env }}</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item required label="DHB 分配" v-bind="fieldFeedback('tenant')">
          <div class="tenant-picker">
            <a-select
              :value="tenant"
              show-search
              option-filter-prop="children"
              :options="orgs"
              :loading="loadingOrgs || loadingOptions"
              :disabled="busy || loadingOrgs || !orgs.length"
              placeholder="输入公司简称搜索，或直接选择"
              not-found-content="未找到匹配的组织"
              @blur="touch('tenant')"
              @change="selectTenant" />
            <a-button :disabled="busy || loadingOrgs" icon="reload" @click="refreshOrganizations">刷新组织</a-button>
          </div>
        </a-form-item>
      </a-form>
      <a-alert v-if="contextError" type="warning" show-icon :message="contextError" class="feedback" />
    </a-card>

    <a-card title="单账号创建" :bordered="false">
      <div slot="extra" class="create-actions">
        <a-button
          type="primary"
          html-type="submit"
          form="factory-person"
          icon="user-add"
          :disabled="busy || loadingOrgs || loadingOptions || mobileCheckBlocksSubmit"
          :loading="creating">一键创建</a-button>
        <a-button icon="file-excel" :disabled="busy" @click="batchVisible = true">批量创建</a-button>
      </div>
      <a-form id="factory-person" class="factory-fields" layout="vertical" @submit.prevent="createOne">
        <a-form-item required label="姓名" v-bind="fieldFeedback('realName')">
          <a-input v-model="person.realName" placeholder="请输入姓名" @blur="touch('realName')" />
        </a-form-item>
        <a-form-item required label="手机号" html-for="factory-mobile" :validate-status="mobileFeedback.status">
          <a-input
            id="factory-mobile"
            v-model.trim="person.mobile"
            :max-length="11"
            inputmode="numeric"
            :aria-invalid="mobileFeedback.status === 'error'"
            :aria-describedby="mobileFeedback.message ? 'factory-mobile-help' : undefined"
            @blur="touch('mobile')"
            placeholder="请输入 11 位手机号" />
          <span v-if="mobileFeedback.message" id="factory-mobile-help" slot="help" aria-live="polite">
            {{ mobileFeedback.message }}
            <a-button v-if="mobileFeedback.retry" type="link" size="small" @click="checkMobile">重新校验</a-button>
          </span>
        </a-form-item>
        <a-form-item required label="岗位类别" v-bind="fieldFeedback('baseRoles')"><a-select
          :value="person.baseRoles"
          mode="multiple"
          option-filter-prop="label"
          :options="options.categories"
          :disabled="!ready"
          placeholder="请选择岗位类别"
          @blur="touch('baseRoles')"
          @change="changeCategory" /></a-form-item>
        <a-form-item required label="岗位名称" v-bind="fieldFeedback('roleIds')"><a-select
          v-model="person.roleIds"
          mode="multiple"
          option-filter-prop="label"
          :options="roles"
          :disabled="!ready || !person.baseRoles.length"
          @blur="touch('roleIds')"
          placeholder="可选择多个岗位" /></a-form-item>
        <a-form-item required label="是否设计师" :validate-status="formErrors.isDesigner ? 'error' : undefined" :help="formErrors.isDesigner"><a-radio-group v-model="person.isDesigner"><a-radio :value="2">否</a-radio><a-radio :value="1">是</a-radio></a-radio-group></a-form-item>
        <a-form-item v-if="person.isDesigner === 1" required label="设计师级别" v-bind="fieldFeedback('designerLevel')">
          <a-select v-model="person.designerLevel" :disabled="!ready" :options="options.levels" placeholder="请选择设计师级别" @blur="touch('designerLevel')" />
        </a-form-item>
      </a-form>
    </a-card>

    <a-card title="单账号创建结果" :bordered="false">
      <a-button v-if="result" slot="extra" icon="copy" size="small" @click="copyResult">复制账号信息</a-button>
      <a-alert v-if="createError" type="error" show-icon :message="createError" />
      <template v-else-if="result">
        <a-tag color="green">创建成功</a-tag>
        <span v-if="result.note" class="muted">{{ result.note }}</span>
        <div class="result-grid">
          <div v-for="field in resultFields" :key="field[0]"><span class="muted">{{ field[0] }}</span><strong>{{ field[1] }}</strong></div>
        </div>
      </template>
      <span v-else class="muted">暂无创建结果</span>
    </a-card>

    <a-modal
      title="批量创建账号"
      :visible="batchVisible"
      :footer="null"
      :closable="!running"
      :keyboard="!running"
      :mask-closable="!running"
      @cancel="batchVisible = false">
      <p>岗位类别可从下拉框选择单项或组合，也可用逗号分隔手填。岗位类别留空按「超级管理」导入，是否设计师留空按「否」导入。</p>
      <a-button icon="download" :disabled="!environment" @click="download()">下载 Excel 模板</a-button>
      <div class="upload-area">
        <label for="factory-file">上传填写好的 Excel</label>
        <input id="factory-file" type="file" accept=".xlsx,.xlsm" :disabled="running || reading" @change="readFile">
        <span class="muted">{{ reading ? '正在读取…' : (fileName ? fileName + ' · ' + rows.length + ' 条' : '支持 .xlsx 和旧版 .xlsm，最多 500 条') }}</span>
      </div>
      <a-alert v-if="batchError" type="error" show-icon :message="batchError" />
      <div v-if="running || outcomes.length" class="progress-area">
        <a-progress :percent="percent" :status="running ? 'active' : (failures || pendingCount ? 'exception' : 'success')" />
        <span>已处理 {{ outcomes.length }} / {{ rows.length }} 条，成功 {{ outcomes.length - failures - pendingCount }} 条，失败 {{ failures }} 条<span v-if="pendingCount">，待核实 {{ pendingCount }} 条</span></span>
      </div>
      <div class="actions">
        <a-button type="primary" :loading="running" :disabled="!ready || !rows.length || reading || !!outcomes.length" @click="createBatch">批量创建</a-button>
        <a-button v-if="outcomes.length && !running" icon="download" @click="download(outcomes)">下载结果 Excel</a-button>
        <span v-if="!ready" class="muted">请先选择组织</span>
      </div>
    </a-modal>
  </main>
</template>

<script>
import { accountRequest, downloadWorkbook, listEnvironments, matchingRoles, personFromRow, readWorkbook } from '@/api/dataFactory'

const emptyOptions = () => ({ categories: [], roles: [], levels: [] })
const batchStatusColumn = 6

export default {
  name: 'DataFactoryAccounts',
  data () {
    return {
      environment: undefined,
      environments: [],
      orgs: [],
      tenant: undefined,
      options: emptyOptions(),
      ready: false,
      loadingOrgs: false,
      loadingOptions: false,
      generation: 0,
      contextError: '',
      mobileCheck: {},
      submitted: false,
      touched: {},
      person: {
        realName: '',
        mobile: '',
        baseRoles: [],
        roleIds: [],
        isDesigner: 2,
        designerLevel: undefined
      },
      creating: false,
      result: null,
      createError: '',
      batchVisible: false,
      rows: [],
      outcomes: [],
      fileName: '',
      reading: false,
      running: false,
      batchError: ''
    }
  },
  computed: {
    busy () { return this.creating || this.running },
    mobileCheckKey () {
      if (!this.tenant || !/^1\d{10}$/.test(this.person.mobile)) return ''
      return [this.environment, this.generation, this.tenant, this.person.mobile].join(':')
    },
    mobileFeedback () {
      if (this.formErrors.mobile && (this.submitted || this.touched.mobile || this.person.mobile.length === 11)) {
        return { status: 'error', message: this.formErrors.mobile }
      }
      return this.mobileCheck.key === this.mobileCheckKey ? this.mobileCheck : {}
    },
    mobileCheckBlocksSubmit () {
      return this.mobileFeedback.available === false || this.mobileFeedback.status === 'validating' || !!this.mobileFeedback.retry
    },
    formErrors () {
      const errors = {}
      const p = this.person
      if (!this.tenant) errors.tenant = '请选择 DHB 组织'
      if (!p.realName.trim()) errors.realName = '请输入姓名'
      if (!p.mobile) errors.mobile = '请输入手机号'
      else if (!/^1\d{10}$/.test(p.mobile)) errors.mobile = '请输入有效的 11 位手机号'
      if (!p.baseRoles.length) errors.baseRoles = '请至少选择一个岗位类别'
      if (!p.roleIds.length) errors.roleIds = '请至少选择一个岗位名称'
      if (p.isDesigner === 1 && this.ready && !p.baseRoles.includes('4')) errors.isDesigner = '设计师的岗位类别须包含项目管理'
      if (p.isDesigner === 1 && !p.designerLevel) errors.designerLevel = '请选择设计师级别'
      return errors
    },
    roles () { return matchingRoles(this.options, this.person.baseRoles) },
    percent () { return this.rows.length ? Math.floor(100 * this.outcomes.length / this.rows.length) : 0 },
    failures () { return this.outcomes.filter(row => row[batchStatusColumn] === '失败').length },
    pendingCount () { return this.outcomes.filter(row => row[batchStatusColumn] === '待核实').length },
    resultFields () {
      const r = this.result
      return r ? [['环境', r.env], ['DHB 分配', r.organization], ['姓名', r.realName], ['手机号', r.mobile], ['系统账号', r.userName], ['系统密码', r.password]] : []
    }
  },
  watch: {
    mobileCheckKey: 'checkMobile'
  },
  created () {
    this.refreshOrganizations()
  },
  beforeRouteLeave (to, from, next) {
    if (this.busy) { this.$message.info('请等待创建完成'); next(false) } else next()
  },
  methods: {
    touch (field) { this.$set(this.touched, field, true) },
    fieldFeedback (field) {
      const help = (this.submitted || this.touched[field]) && this.formErrors[field]
      return help ? { validateStatus: 'error', help } : {}
    },
    resetTenant () {
      this.generation++
      this.ready = this.loadingOptions = false
      this.options = emptyOptions()
      this.tenant = this.person.designerLevel = undefined
      this.submitted = false
      this.touched = {}
      this.person.baseRoles = []
      this.person.roleIds = []
      this.result = null
      this.createError = this.contextError = this.batchError = this.fileName = ''
      this.rows = []
      this.outcomes = []
    },
    changeEnvironment (env) {
      this.environment = env
      this.refreshOrganizations()
    },
    async refreshOrganizations () {
      if (this.busy) return
      this.resetTenant()
      this.orgs = []
      const id = this.generation
      this.loadingOrgs = true
      try {
        if (!this.environments.length) {
          const envs = await listEnvironments()
          if (id !== this.generation) return
          this.environments = envs
          this.environment = envs.includes('test') ? 'test' : envs[0]
        }
        if (!this.environment) throw new Error('暂无已启用的环境')
        const orgs = await accountRequest('organizations', this.environment)
        if (id !== this.generation) return
        this.orgs = orgs
        this.$message.success('查询成功，共 ' + orgs.length + ' 个组织')
        if (!orgs.length) this.contextError = '当前环境暂无可分配的 DHB 组织'
      } catch (e) { if (id === this.generation) this.contextError = e.message } finally {
        if (id === this.generation) this.loadingOrgs = false
      }
    },
    async selectTenant (tenant) {
      this.resetTenant()
      this.tenant = tenant
      const id = this.generation
      this.loadingOptions = true
      try {
        const options = await accountRequest('options', this.environment, tenant)
        if (id !== this.generation) return
        this.options = options
        const category = options.categories.find(o => o.label === '超级管理')
        this.person.baseRoles = category ? [category.value] : []
        this.ready = true
      } catch (e) { if (id === this.generation) { this.contextError = e.message; this.tenant = undefined } } finally {
        if (id === this.generation) this.loadingOptions = false
      }
    },
    changeCategory (values) {
      this.person.baseRoles = values
      const allowed = new Set(this.roles.map(role => role.value))
      this.person.roleIds = this.person.roleIds.filter(id => allowed.has(id))
      this.touch('baseRoles')
    },
    async checkMobile () {
      const key = this.mobileCheckKey
      if (!key) { this.mobileCheck = {}; return }
      const pending = { key, status: 'validating', message: '正在校验手机号…' }
      this.mobileCheck = pending
      let feedback
      try {
        const { available, message } = await accountRequest('check-mobile', this.environment, this.tenant, { mobile: this.person.mobile })
        feedback = { key, available, status: available ? 'success' : 'error', message }
      } catch (e) {
        feedback = { key, status: 'error', message: e.message, retry: true }
      }
      if (this.mobileCheck === pending && this.mobileCheckKey === key) this.mobileCheck = feedback
    },
    async createOne () {
      if (this.busy) return
      this.submitted = true
      if (Object.keys(this.formErrors).length || !this.ready || this.mobileFeedback.available !== true) return
      this.result = null
      this.createError = ''
      const { realName, mobile, baseRoles, roleIds, isDesigner, designerLevel } = this.person
      const p = {
        realName: realName.trim(),
        mobile,
        userName: realName.trim() + '1',
        password: '123456Ab',
        gender: 1,
        baseRole: baseRoles.join(','),
        roleIds,
        isDesigner,
        designerLevel: isDesigner === 1 ? designerLevel : undefined
      }
      this.creating = true
      const key = this.mobileCheckKey
      try {
        const account = await accountRequest('create', this.environment, this.tenant, p)
        this.result = { ...account, env: this.environment, organization: this.orgs.find(org => org.value === this.tenant).label }
        if (this.mobileCheckKey === key) this.mobileCheck = { key, status: 'success', available: false }
        this.$message.success('账号创建成功')
      } catch (e) {
        this.createError = e.message
        if (this.mobileCheckKey === key) this.checkMobile()
      } finally {
        this.creating = false
      }
    },
    async copyResult () {
      const value = this.resultFields.map(f => f.join('：')).join('\n')
      try {
        if (window.isSecureContext && navigator.clipboard) await navigator.clipboard.writeText(value)
        else {
          const area = document.createElement('textarea')
          area.value = value
          document.body.appendChild(area)
          area.select()
          const copied = document.execCommand('copy')
          area.remove()
          if (!copied) throw new Error()
        }
        this.$message.success('账号信息已复制')
      } catch (_) { this.$message.error('复制失败，请手动选择账号信息复制') }
    },
    async readFile (event) {
      const file = event.target.files[0]
      event.target.value = ''
      if (!file) return
      this.rows = []
      this.outcomes = []
      this.batchError = this.fileName = ''
      this.reading = true
      const id = this.generation
      try {
        if (!/\.xls[xm]$/i.test(file.name) || file.size > 1048576) throw new Error('请选择 1 MB 以内的 .xlsm 或 .xlsx 文件')
        const rows = await readWorkbook(file)
        if (id === this.generation) { this.rows = rows; this.fileName = file.name }
      } catch (e) { if (id === this.generation) this.batchError = e.message } finally { this.reading = false }
    },
    async createBatch () {
      if (!this.ready || this.busy || this.outcomes.length || !this.rows.length) return
      this.running = true
      try {
        for (const row of this.rows) {
          try {
            const p = personFromRow(row, this.options)
            const account = await accountRequest('create', this.environment, this.tenant, p)
            this.outcomes.push([...row, '成功', '', account.userName, account.password])
          } catch (e) { this.outcomes.push([...row, e.message.includes('待核实') ? '待核实' : '失败', e.message, '', '']) }
        }
      } finally { this.running = false }
    },
    async download (rows) {
      try { await downloadWorkbook(rows, this.environment) } catch (e) { this.$message.error(e.message) }
    }
  }
}
</script>

<style scoped>
.factory { padding: 24px; min-height: calc(100vh - 64px); background: linear-gradient(135deg, #f1f7fe, #f5f7fb 55%, #fff); }
.factory .ant-card { margin: 0 auto 16px; border-radius: 12px; box-shadow: 0 6px 24px rgba(28, 48, 78, .06); }
.factory-fields { width: 100%; max-width: 720px; }
.factory-fields .ant-form-item { margin-bottom: 16px; }
.factory-fields .ant-form-item:last-child { margin-bottom: 0; }
.result-grid { display: grid; margin-top: 12px; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 12px; }
.result-grid strong { display: block; overflow-wrap: anywhere; color: rgba(0, 0, 0, .85); }
.muted { color: #697586; font-size: 13px; }
.tenant-picker { display: flex; align-items: center; gap: 8px; }
.tenant-picker .ant-select { flex: 1; min-width: 0; }
.create-actions { display: flex; gap: 8px; }
.actions { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; padding-top: 8px; }
.feedback, .progress-area { margin-top: 16px; }
.upload-area { margin: 18px 0; display: grid; gap: 10px; padding: 16px; background: #fafcff; border: 1px dashed #b8cde3; border-radius: 4px; }
@media (max-width: 820px) {
  .factory { padding: 12px; }
}
</style>
