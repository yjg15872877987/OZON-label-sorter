import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import App from './App.vue'

describe('App', () => {
  it('shows import controls, inventory table, and selected model panel', () => {
    const wrapper = mount(App)

    expect(wrapper.text()).toContain('WB/Ozon 诚实标签分标器')
    expect(wrapper.text()).toContain('主文件夹名称')
    expect(wrapper.text()).toContain('导入PDF或ZIP')
    expect(wrapper.text()).toContain('删除当前导入')
    expect(wrapper.text()).toContain('型号库存统计')
    expect(wrapper.text()).toContain('箱数和文件名称')
    expect(wrapper.text()).toContain('分箱已选清单')
    expect(wrapper.text()).toContain('保存到当前箱')
    expect(wrapper.text()).toContain('开始分标')
  })
})
