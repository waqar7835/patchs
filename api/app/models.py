from sqlalchemy import Boolean, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Product(Base):
    """A ready-made patch. Prices are stored in minor units (pence / cents)."""

    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    type: Mapped[str] = mapped_column(String(20))  # "embroidered" | "dtf"
    image: Mapped[str] = mapped_column(String(255))
    price_gbp: Mapped[int | None] = mapped_column(Integer, nullable=True)
    price_usd: Mapped[int | None] = mapped_column(Integer, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    stock: Mapped[list["ProductStock"]] = relationship(
        back_populates="product", cascade="all, delete-orphan"
    )


class ProductStock(Base):
    """Stock held in one country. A product is sold where quantity > 0."""

    __tablename__ = "product_stock"
    __table_args__ = (UniqueConstraint("product_id", "country", name="uq_stock_product_country"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"))
    country: Mapped[str] = mapped_column(String(2))  # "UK" | "US"
    quantity: Mapped[int] = mapped_column(Integer, default=0)

    product: Mapped[Product] = relationship(back_populates="stock")
