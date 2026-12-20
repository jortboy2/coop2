import { useState, useEffect, useRef } from "react";
import "./App.css";

function App() {
  const API_URL = "https://vannghimomo.onrender.com";

  const [quantity, setQuantity] = useState(1);
  const [price, setPrice] = useState(0);
  const [sku, setSku] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingPrice, setLoadingPrice] = useState(true);
  const [error, setError] = useState("");

  const processing = useRef(false);

  const amount = price * quantity;

  const formatMoney = (value) => {
    return new Intl.NumberFormat("vi-VN").format(value) + " đ";
  };

  // Tự động lấy giá
  useEffect(() => {
    const controller = new AbortController();

    const getPrice = async () => {
      try {
        setLoadingPrice(true);

        const response = await fetch(`${API_URL}/coop-price`, {
          cache: "no-store",
          signal: controller.signal,
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Lỗi lấy giá");
        }

        const productPrice = Number(data.price);

        if (
          !Number.isSafeInteger(productPrice) ||
          productPrice <= 0 ||
          !data.sku
        ) {
          throw new Error("Thông tin sản phẩm không hợp lệ");
        }

        setPrice(productPrice);
        setSku(String(data.sku));
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPrice(false);
        }
      }
    };

    getPrice();

    return () => controller.abort();
  }, []);

  // Thay đổi số lượng
  const changeQuantity = (value) => {
    if (!Number.isInteger(value) || value < 1 || value > 100) {
      return;
    }

    setQuantity(value);
    setError("");
  };

  // Tạo thanh toán
  const handlePayment = async () => {
    if (processing.current || loading || loadingPrice || !price || !sku) {
      return;
    }

    processing.current = true;

    setLoading(true);
    setError("");

    const paymentTab = window.open("about:blank", "_blank");

    try {
      if (paymentTab) {
        paymentTab.opener = null;

        paymentTab.document.title = "Đang tạo thanh toán";

        paymentTab.document.body.style.margin = "0";

        paymentTab.document.body.innerHTML = `
          <div style="
            height:100vh;
            display:flex;
            flex-direction:column;
            justify-content:center;
            align-items:center;
            background:#f8f8fc;
            font-family:Arial;
          ">
            <style>
              @keyframes spin {
                to { transform:rotate(360deg); }
              }
            </style>

            <div style="
              width:42px;
              height:42px;
              border:4px solid #f5d4e7;
              border-top-color:#ae2070;
              border-radius:50%;
              animation:spin 0.8s linear infinite;
            "></div>

            <h3 style="color:#ae2070">
              Đang tạo thanh toán...
            </h3>

            <p style="color:#888">
              Vui lòng chờ trong giây lát
            </p>
          </div>
        `;
      }

      // Tạo mã mới cho mỗi đơn
      // Giữ mã cũ nếu lần trước bị lỗi mạng
      const storageKey = `coop-${sku}-${quantity}-${amount}`;

      let requestId = sessionStorage.getItem(storageKey);

      if (!requestId) {
        requestId = crypto.randomUUID();

        sessionStorage.setItem(storageKey, requestId);
      }

      console.log("Request ID:", requestId);

      const response = await fetch(`${API_URL}/coop-create-2`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          quantity,

          requestId,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Không thể tạo thanh toán");
      }

      if (Number(data.amount) !== amount) {
        throw new Error("Số tiền không khớp");
      }

      if (String(data.sku) !== sku) {
        throw new Error("SKU không khớp");
      }

      if (Number(data.quantity) !== quantity) {
        throw new Error("Số lượng không khớp");
      }

      if (!data.returnUrl) {
        throw new Error("Không nhận được link MoMo");
      }

      const url = new URL(data.returnUrl);

      if (
        url.origin !== "https://payment.momo.vn" ||
        url.pathname !== "/v2/gateway/pay" ||
        url.username ||
        url.password ||
        !url.searchParams.get("t") ||
        !url.searchParams.get("s")
      ) {
        throw new Error("Link MoMo không hợp lệ");
      }

      // Thành công thì cho phép tạo đơn mới
      sessionStorage.removeItem(storageKey);

      // Tự chuyển sang tab MoMo
      if (paymentTab && !paymentTab.closed) {
        paymentTab.location.replace(data.returnUrl);
        paymentTab.focus();
      } else {
        window.location.assign(data.returnUrl);
      }
    } catch (err) {
      if (paymentTab && !paymentTab.closed) {
        paymentTab.close();
      }

      console.error(err.message);
      setError(err.message);
    } finally {
      processing.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="App">
      <div className="payment-card">
        <div className="header">
          <h1>Thanh toán</h1>
          <p>Nhập số lượng cần thanh toán</p>
        </div>

        <div className="amount-box">
          <span>Số tiền thanh toán</span>

          <h2>{loadingPrice ? "Đang lấy giá..." : formatMoney(amount)}</h2>
        </div>
        <a
          href="https://applinks.momo.vn/payment/v2?action=payWithApp&isScanQR=false&scanQR=false&serviceType=webApp&sid=TU9NT09SUjgyMDI1MTIxMXxUUUM1QTBWT1FKT1gtMjYxMjIwMjI5NTgzMTM1NDA&v=3.0&deeplinkCallback=https%3A%2F%2Fpayment-v2.tekoapis.com%2Fapi%2Fv2%2Fpayment%2Freturn%2Fmomoaio&callBackUrl=https%3A%2F%2Fpayment-v2.tekoapis.com%2Fapi%2Fv2%2Fpayment%2Freturn%2Fmomoaio&fb=store&h=tUZWHSklxXnmGePWeFdjkddd8NW0QrJmyNtHOYgt0ractug8"
          className="payment-btn"
          target="_self"
          style={{
            textDecoration: "none",
            cursor: "pointer",
            background: "#ae2070",
            color: "white",
            padding: "16px",
            borderRadius: "14px",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            fontWeight: "bold",
            fontSize: "17px",
          }}
        >
          Mở ứng dụng MoMo
        </a>
        <div className="quantity-section">
          <span>Số lượng</span>

          <div className="quantity-control">
            <button
              onClick={() => changeQuantity(quantity - 1)}
              disabled={quantity <= 1 || loading}
            >
              −
            </button>

            <input
              type="number"
              min="1"
              max="100"
              value={quantity}
              disabled={loading}
              onFocus={(e) => e.target.select()}
              onChange={(e) => changeQuantity(Number(e.target.value))}
            />

            <button
              onClick={() => changeQuantity(quantity + 1)}
              disabled={quantity >= 100 || loading}
            >
              +
            </button>
          </div>
        </div>

        <div className="divider"></div>

        <div className="info-row">
          <span>Đơn giá</span>
          <strong>{formatMoney(price)}</strong>
        </div>

        <div className="info-row">
          <span>Số lượng</span>
          <strong>× {quantity}</strong>
        </div>

        <div className="info-row total">
          <span>Tổng tiền</span>
          <strong>{formatMoney(amount)}</strong>
        </div>

        {error && <div className="error">{error}</div>}

        <button
          className="payment-btn"
          onClick={handlePayment}
          disabled={loading || loadingPrice || price <= 0}
        >
          {loading ? (
            <>
              <div className="spinner"></div>
              Đang tạo thanh toán...
            </>
          ) : loadingPrice ? (
            "Đang lấy giá..."
          ) : (
            "Thanh toán MoMo"
          )}
        </button>
      </div>
    </div>
  );
}

export default App;
