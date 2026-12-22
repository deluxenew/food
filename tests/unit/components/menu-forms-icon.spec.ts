// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import CategoryForm from '../../../app/components/domain/menu/CategoryForm.vue';
import ProductForm from '../../../app/components/domain/menu/ProductForm.vue';
import type { Category, CategoryPayload, Product, ProductPayload } from '../../../app/types/domains/menu';

/**
 * A6: icon в payload форм категории/товара. UI-компоненты форм — стабы
 * (AppInput/AppButton/AppModal/AppIcon/IconPicker/ImagePicker): проверяется
 * payload, не рендер. Компоненты из шаблона резолвятся через global.components
 * (в vitest нет авто-import Nuxt). ImagePicker закрыт фазой 4: загрузка фото
 * — через filesApi (мок в image-picker.spec.ts), здесь — только payload.
 */

/** Значение, которое «пикер» эмитит при клике (меняется per-тест). */
let pickerValue: string | null = 'fluent-emoji:taco';

const FieldStub = defineComponent({
  name: 'AppInput',
  props: {
    modelValue: { type: String, default: '' },
    testId: { type: String, default: undefined },
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () =>
      h('input', {
        'data-testid': props.testId,
        value: props.modelValue,
        onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLInputElement).value),
      });
  },
});

const ButtonStub = defineComponent({
  name: 'AppButton',
  props: { label: { type: String, default: '' } },
  setup(props) {
    return () => h('button', props.label);
  },
});

const ModalStub = defineComponent({
  name: 'AppModal',
  props: { open: Boolean, title: String },
  emits: ['close'],
  setup(props, { slots }) {
    return () => (props.open ? slots.default?.() : null);
  },
});

const IconStub = defineComponent({
  name: 'AppIcon',
  setup() {
    return () => h('span');
  },
});

const IconPickerStub = defineComponent({
  name: 'IconPicker',
  props: { modelValue: { type: String, default: null } },
  emits: ['update:modelValue'],
  setup(_props, { emit }) {
    return () =>
      h('button', {
        type: 'button',
        'data-testid': 'picker-emit',
        onClick: () => emit('update:modelValue', pickerValue),
      }, 'пикер');
  },
});

/** ImagePicker (фаза 4): загрузка фото — вне объёма этого спека. */
const ImagePickerStub = defineComponent({
  name: 'ImagePicker',
  props: {
    tenantSlug: { type: String, default: '' },
    inputTestId: { type: String, default: undefined },
  },
  emits: ['selected', 'error'],
  setup() {
    return () => h('span', { 'data-testid': 'image-picker-stub' });
  },
});

const globals = {
  components: {
    AppInput: FieldStub,
    AppSelect: FieldStub,
    AppButton: ButtonStub,
    AppModal: ModalStub,
    AppIcon: IconStub,
    IconPicker: IconPickerStub,
    ImagePicker: ImagePickerStub,
  },
};

function categoryFixture(overrides: Partial<Category> = {}): Category {
  return {
    id: 'cat-1',
    tenantSlug: 'demo-shaurma',
    name: 'Шаурма',
    slug: 'shawarma',
    description: null,
    sortOrder: 0,
    isActive: true,
    icon: null,
    ...overrides,
  };
}

function productFixture(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-1',
    tenantSlug: 'demo-shaurma',
    categoryId: 'cat-1',
    slug: 'shaurma-kurka',
    name: 'Шаурма курка',
    description: null,
    imageUrl: null,
    icon: null,
    basePrice: 25000,
    oldPrice: null,
    preparationTimeMin: 10,
    weightGrams: null,
    calories: null,
    isActive: true,
    isStopList: false,
    sortOrder: 0,
    modifierGroupIds: [],
    tags: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function submitted<T>(wrapper: VueWrapper): T {
  const payload = wrapper.emitted('submit')?.[0]?.[0];
  expect(payload, 'форма не отдала submit').toBeDefined();
  return payload as T;
}

describe('CategoryForm: icon в payload', () => {
  it('создание без выбора — icon: null', async () => {
    const wrapper = mount(CategoryForm, { global: globals });
    await wrapper.get('[data-testid="category-name"]').setValue('Test Category');
    await wrapper.find('form').trigger('submit');
    const payload = submitted<CategoryPayload>(wrapper);
    expect(payload.icon).toBeNull();
    expect(payload.slug).toBe('test-category');
  });

  it('редактирование — существующая иконка сохраняется', async () => {
    const wrapper = mount(CategoryForm, {
      props: { category: categoryFixture({ icon: 'fluent-emoji:jar' }) },
      global: globals,
    });
    await wrapper.find('form').trigger('submit');
    expect(submitted<CategoryPayload>(wrapper).icon).toBe('fluent-emoji:jar');
  });

  it('выбор через пикер — payload.icon = выбранное имя', async () => {
    pickerValue = 'fluent-emoji:taco';
    const wrapper = mount(CategoryForm, { global: globals });
    await wrapper.get('[data-testid="category-name"]').setValue('Test Category');
    // Открыть модалку пикера и выбрать иконку.
    await wrapper.get('[data-testid="category-icon-open"]').trigger('click');
    await wrapper.get('[data-testid="picker-emit"]').trigger('click');
    await wrapper.find('form').trigger('submit');
    expect(submitted<CategoryPayload>(wrapper).icon).toBe('fluent-emoji:taco');
  });

  it('очистка через пикер — payload.icon: null', async () => {
    pickerValue = null; // «Убрать» в IconPicker эмитит null
    const wrapper = mount(CategoryForm, {
      props: { category: categoryFixture({ icon: 'fluent-emoji:jar' }) },
      global: globals,
    });
    await wrapper.get('[data-testid="category-icon-open"]').trigger('click');
    await wrapper.get('[data-testid="picker-emit"]').trigger('click');
    await wrapper.find('form').trigger('submit');
    expect(submitted<CategoryPayload>(wrapper).icon).toBeNull();
  });
});

describe('ProductForm: icon и imageUrl независимы в payload', () => {
  it('редактирование — icon и фото сохраняются вместе', async () => {
    const wrapper = mount(ProductForm, {
      props: {
        product: productFixture({ icon: 'fluent-emoji:burrito', imageUrl: 'https://cdn/img.png' }),
        categories: [categoryFixture()],
      },
      global: globals,
    });
    await wrapper.find('form').trigger('submit');
    const payload = submitted<ProductPayload>(wrapper);
    expect(payload.icon).toBe('fluent-emoji:burrito');
    expect(payload.imageUrl).toBe('https://cdn/img.png');
    // Свежей загрузки нет → imageId не отправляется (backend фото не трогает).
    expect(payload.imageId).toBeUndefined();
  });

  it('создание: вкладка «Иконка» → выбор → payload содержит icon и null imageUrl', async () => {
    pickerValue = 'fluent-emoji:taco';
    const wrapper = mount(ProductForm, {
      props: { categories: [categoryFixture()] },
      global: globals,
    });
    await wrapper.get('[data-testid="product-name"]').setValue('Icon Burger');
    await wrapper.get('[data-testid="product-price"]').setValue('250');
    await wrapper.get('[data-testid="product-media-icon"]').trigger('click');
    await wrapper.get('[data-testid="picker-emit"]').trigger('click');
    await wrapper.find('form').trigger('submit');
    const payload = submitted<ProductPayload>(wrapper);
    expect(payload.icon).toBe('fluent-emoji:taco');
    expect(payload.imageUrl).toBeNull();
    expect(payload.priceCents).toBe(25_000);
  });

  it('фото без иконки — payload.icon: null (поля независимы)', async () => {
    const wrapper = mount(ProductForm, {
      props: {
        product: productFixture({ imageUrl: 'https://cdn/photo.png' }),
        categories: [categoryFixture()],
      },
      global: globals,
    });
    await wrapper.find('form').trigger('submit');
    const payload = submitted<ProductPayload>(wrapper);
    expect(payload.icon).toBeNull();
    expect(payload.imageUrl).toBe('https://cdn/photo.png');
  });

  it('смена иконки не стирает фото', async () => {
    pickerValue = 'fluent-emoji:pizza';
    const wrapper = mount(ProductForm, {
      props: {
        product: productFixture({ icon: 'fluent-emoji:burrito', imageUrl: 'https://cdn/img.png' }),
        categories: [categoryFixture()],
      },
      global: globals,
    });
    await wrapper.get('[data-testid="product-media-icon"]').trigger('click');
    await wrapper.get('[data-testid="picker-emit"]').trigger('click');
    await wrapper.find('form').trigger('submit');
    const payload = submitted<ProductPayload>(wrapper);
    expect(payload.icon).toBe('fluent-emoji:pizza');
    expect(payload.imageUrl).toBe('https://cdn/img.png');
  });
});