<template>
  <main class="factory-cleanup">
    <a-card title="B端小程序账号清理" :bordered="false">
      <a-form class="cleanup-fields" layout="vertical" @submit.prevent="preview">
        <a-form-item label="环境" required>
          <a-select v-model="env" aria-label="环境" :disabled="running">
            <a-select-option value="test">test</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item
          label="手机号"
          required
          html-for="cleanup-mobile"
          :validate-status="mobileError ? 'error' : undefined"
          :help="mobileError">
          <a-input
            id="cleanup-mobile"
            v-model.trim="mobile"
            inputmode="numeric"
            placeholder="请输入 11 位手机号"
            :disabled="running"
            :aria-invalid="Boolean(mobileError)" />
        </a-form-item>
        <div class="cleanup-actions">
          <a-button html-type="submit" :loading="previewing" :disabled="running || !validMobile">查询</a-button>
          <a-button type="danger" :loading="running" :disabled="!canClean" @click="clean">一键清理</a-button>
        </div>
        <a-alert v-if="error" class="cleanup-error" type="error" show-icon :message="error" />
      </a-form>
    </a-card>
    <a-card v-if="result" :title="finished ? '清理结果' : '清理前预览'" :bordered="false">
      <a-alert
        :type="finished ? (remaining ? 'warning' : 'success') : 'info'"
        show-icon
        :message="summary" />
      <a-table
        class="result-table"
        row-key="table"
        size="small"
        :columns="columns"
        :data-source="tables"
        :pagination="false"
        :expanded-row-keys="expandedRows"
        @expandedRowsChange="keys => expandedRows = keys">
        <template slot="tableName" slot-scope="value">
          <strong>{{ tableLabels[value] }}</strong>
          <span class="table-code">{{ value }}</span>
        </template>
        <template slot="beforeCount" slot-scope="value">{{ value.length }}</template>
        <template slot="deletedCount" slot-scope="value">
          <span :class="{ 'deleted-count': value > 0 }">{{ value }}</span>
        </template>
        <template slot="afterCount" slot-scope="value">{{ value.length }}</template>
        <template slot="status" slot-scope="value, row">
          <a-tag :color="rowStatus(row).color">{{ rowStatus(row).label }}</a-tag>
        </template>
        <template slot="expandedRowRender" slot-scope="row">
          <div class="snapshot-grid" :class="{ 'snapshot-comparison': finished }">
            <section v-for="snapshot in snapshots(row)" :key="snapshot.label">
              <h4>{{ snapshot.label }}</h4>
              <p v-if="!snapshot.records.length" class="empty-records">无匹配记录</p>
              <div v-else class="record-scroll">
                <table class="record-table">
                  <thead>
                    <tr>
                      <th v-for="field in Object.keys(snapshot.records[0])" :key="field" scope="col">{{ field }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="record in snapshot.records" :key="record.id">
                      <td v-for="(cell, field) in record" :key="field">{{ cell == null || cell === '' ? '—' : cell }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </template>
      </a-table>
    </a-card>
  </main>
</template>

<script>
import { cleanupMiniProgramAccount, previewMiniProgramAccount } from '@/api/dataFactory'

const tableLabels = {
  cid_user_ability_profile_role: '能力角色',
  cid_user_ability_profile: '能力档案',
  cid_user_ability_base: '能力基础信息',
  cid_user_ability_case: '能力案例',
  cid_designer_register: '设计师注册',
  cid_designer: '设计师资料'
}

export default {
  name: 'DataFactoryMiniProgramCleanup',
  data () {
    return {
      env: 'test',
      mobile: '',
      mobileError: '',
      error: '',
      previewing: false,
      running: false,
      result: null,
      expandedRows: [],
      previewTimer: null,
      previewVersion: 0,
      tableLabels
    }
  },
  computed: {
    validMobile () { return /^1\d{10}$/.test(this.mobile) },
    tables () {
      return (this.result || []).filter(row => row.cleanupTarget)
    },
    finished () { return this.tables.some(row => Array.isArray(row.after)) },
    pendingCount () {
      return this.tables.reduce((sum, row) => sum + row.before.length, 0)
    },
    remaining () {
      return this.tables.reduce((sum, row) => sum + (row.after ? row.after.length : 0), 0)
    },
    canClean () {
      return this.validMobile && this.pendingCount > 0 && !this.finished && !this.running && !this.previewing && !this.error
    },
    columns () {
      const columns = [
        { title: '数据表', dataIndex: 'table', scopedSlots: { customRender: 'tableName' } },
        { title: '清理前', dataIndex: 'before', align: 'right', width: 100, scopedSlots: { customRender: 'beforeCount' } }
      ]
      if (this.finished) {
        columns.push(
          { title: '实际删除', dataIndex: 'deleted', align: 'right', width: 100, scopedSlots: { customRender: 'deletedCount' } },
          { title: '清理后', dataIndex: 'after', align: 'right', width: 100, scopedSlots: { customRender: 'afterCount' } }
        )
      }
      columns.push({ title: '状态', key: 'status', width: 112, scopedSlots: { customRender: 'status' } })
      return columns
    },
    summary () {
      if (!this.finished) {
        return this.pendingCount ? '命中 ' + this.pendingCount + ' 条待清理记录' : '暂无待清理数据'
      }
      const deleted = this.tables.reduce((sum, row) => sum + row.deleted, 0)
      if (this.remaining) return '实际删除 ' + deleted + ' 条，复查仍有 ' + this.remaining + ' 条待清理记录'
      return deleted ? '清理成功，共删除 ' + deleted + ' 条记录，复查已清空' : '复查已无待清理记录，本次删除 0 条'
    }
  },
  watch: {
    mobile () {
      clearTimeout(this.previewTimer)
      this.previewVersion++
      this.previewing = false
      this.mobileError = ''
      this.error = ''
      this.result = null
      this.expandedRows = []
      if (this.validMobile) this.previewTimer = setTimeout(() => this.preview(), 350)
    }
  },
  beforeDestroy () {
    clearTimeout(this.previewTimer)
    this.previewVersion++
  },
  methods: {
    async preview () {
      if (this.running) return
      if (!this.validMobile) {
        this.mobileError = '请输入 11 位手机号'
        return
      }
      clearTimeout(this.previewTimer)
      const version = ++this.previewVersion
      this.error = ''
      this.previewing = true
      try {
        const tables = await previewMiniProgramAccount(this.env, this.mobile)
        if (version === this.previewVersion) {
          this.result = tables
          this.expandedRows = []
        }
      } catch (error) {
        if (version === this.previewVersion) this.error = error.message
      } finally {
        if (version === this.previewVersion) this.previewing = false
      }
    },
    async clean () {
      if (!this.canClean) return
      this.error = ''
      this.running = true
      try {
        this.result = await cleanupMiniProgramAccount(this.env, this.mobile)
      } catch (error) {
        this.error = error.message
      } finally {
        this.running = false
      }
    },
    rowStatus (row) {
      if (!this.finished) return row.before.length ? { label: '待清理', color: 'orange' } : { label: '无记录' }
      if (row.after.length) return { label: '仍有记录', color: 'orange' }
      return row.deleted ? { label: '已清理', color: 'green' } : { label: '无记录' }
    },
    snapshots (row) {
      const snapshots = [{ label: '清理前', records: row.before }]
      if (this.finished) snapshots.push({ label: '清理后', records: row.after })
      return snapshots
    }
  }
}
</script>

<style lang="less" scoped>
.factory-cleanup {
  display: grid;
  gap: 16px;

  /deep/ .ant-card {
    border-radius: 8px;
  }
}

.cleanup-fields {
  max-width: 640px;
}

.cleanup-actions {
  display: flex;
  gap: 8px;
}

.cleanup-error {
  margin-top: 16px;
}

.result-table {
  margin-top: 16px;
  overflow-x: auto;

  /deep/ .ant-table {
    min-width: 580px;
  }
}

.table-code {
  display: block;
  color: #637286;
  font-size: 12px;
}

.deleted-count {
  color: #237804;
  font-weight: 600;
}

.snapshot-grid {
  display: grid;
  gap: 16px;

  section {
    min-width: 0;
  }
}

@media (min-width: 768px) {
  .snapshot-comparison {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.empty-records {
  color: #637286;
  margin-bottom: 0;
}

.record-scroll {
  max-height: 280px;
  overflow: auto;
}

.record-table {
  width: 100%;
  background: #fff;

  th,
  td {
    border: 1px solid #e8e8e8;
    padding: 6px 10px;
    white-space: nowrap;
  }
}
</style>
